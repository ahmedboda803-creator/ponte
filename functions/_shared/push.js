// إشعارات الموبايل لصاحب المطعم (Web Push).
// بنبعت إشعار من غير نص مشفّر: الطلب الجديد بيوصل كتنبيه، والتفاصيل في اللوحة.

function bytesToB64Url(bytes) {
  let binary = "";
  const view = new Uint8Array(bytes);
  for (let i = 0; i < view.length; i += 1) binary += String.fromCharCode(view[i]);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function b64UrlToBytes(text) {
  const padded = String(text || "").replace(/-/g, "+").replace(/_/g, "/");
  const binary = atob(padded + "===".slice((padded.length + 3) % 4));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

async function vapidConfig(env) {
  const rows = await env.DB.prepare("SELECT key, value FROM settings WHERE key LIKE 'vapid%'").all();
  const config = {};
  (rows.results || []).forEach((row) => { if (row && row.key) config[row.key] = row.value; });
  return config;
}

async function vapidJwt(config, audience) {
  const pub = b64UrlToBytes(config.vapid_public);
  if (pub.length !== 65) throw new Error("vapid key");
  const jwk = {
    kty: "EC",
    crv: "P-256",
    x: bytesToB64Url(pub.slice(1, 33)),
    y: bytesToB64Url(pub.slice(33, 65)),
    d: config.vapid_private,
    ext: true
  };
  const key = await crypto.subtle.importKey("jwk", jwk, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  const header = bytesToB64Url(new TextEncoder().encode(JSON.stringify({ typ: "JWT", alg: "ES256" })));
  const claims = bytesToB64Url(new TextEncoder().encode(JSON.stringify({
    aud: audience,
    exp: Math.floor(Date.now() / 1000) + 6 * 60 * 60,
    sub: config.vapid_subject || "mailto:orders@bonde.pages.dev"
  })));
  const body = header + "." + claims;
  const signature = await crypto.subtle.sign(
    { name: "ECDSA", hash: "SHA-256" },
    key,
    new TextEncoder().encode(body)
  );
  return body + "." + bytesToB64Url(new Uint8Array(signature));
}

export async function sendPush(env, options) {
  const config = await vapidConfig(env);
  if (!config.vapid_public || !config.vapid_private) {
    return { sent: 0, failed: 0, skipped: "no-keys" };
  }
  const rows = await env.DB.prepare("SELECT endpoint FROM push_subs").all();
  const endpoints = (rows.results || []).map((row) => row.endpoint).filter(Boolean);
  if (!endpoints.length) return { sent: 0, failed: 0, skipped: "no-subs" };

  let sent = 0;
  let failed = 0;
  const dead = [];
  for (const endpoint of endpoints) {
    try {
      const audience = new URL(endpoint).origin;
      const jwt = await vapidJwt(config, audience);
      const response = await fetch(endpoint, {
        method: "POST",
        headers: {
          TTL: String((options && options.ttl) || 3600),
          Authorization: "vapid t=" + jwt + ", k=" + config.vapid_public
        }
      });
      if (response.status === 404 || response.status === 410) {
        dead.push(endpoint);
        failed += 1;
      } else if (response.ok) {
        sent += 1;
      } else {
        failed += 1;
      }
    } catch (error) {
      failed += 1;
    }
  }
  for (const endpoint of dead) {
    await env.DB.prepare("DELETE FROM push_subs WHERE endpoint = ?").bind(endpoint).run();
  }
  return { sent, failed, removed: dead.length };
}

// أدوات مشتركة: تشفير كلمة السر، الجلسات، الكوكيز، وتحديد المحاولات.

export const SESSION_COOKIE = "bonde_session";
export const SESSION_SECONDS = 60 * 60 * 24 * 30;
export const PBKDF2_ITERATIONS = 100000;

export function json(data, status = 200, extraHeaders) {
  const headers = Object.assign(
    {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      "x-content-type-options": "nosniff"
    },
    extraHeaders || {}
  );
  return new Response(JSON.stringify(data), { status, headers });
}

export function fail(message, status = 400) {
  return json({ error: message }, status);
}

function bytesToB64(bytes) {
  let binary = "";
  const view = new Uint8Array(bytes);
  for (let i = 0; i < view.length; i += 1) binary += String.fromCharCode(view[i]);
  return btoa(binary);
}

function b64ToBytes(text) {
  const binary = atob(text);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

function bytesToB64Url(bytes) {
  return bytesToB64(bytes).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function randomToken(byteLength = 32) {
  const bytes = new Uint8Array(byteLength);
  crypto.getRandomValues(bytes);
  return bytesToB64Url(bytes);
}

export function randomId(prefix) {
  return prefix + "_" + randomToken(9);
}

export async function sha256Hex(text) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

export async function derivePassword(password, saltB64, iterations) {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(password),
    { name: "PBKDF2" },
    false,
    ["deriveBits"]
  );
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", salt: b64ToBytes(saltB64), iterations, hash: "SHA-256" },
    key,
    256
  );
  return bytesToB64(bits);
}

export async function makePasswordRecord(password) {
  const salt = bytesToB64(crypto.getRandomValues(new Uint8Array(16)));
  const hash = await derivePassword(password, salt, PBKDF2_ITERATIONS);
  return { salt, hash, iterations: PBKDF2_ITERATIONS };
}

function constantTimeEqual(a, b) {
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export async function verifyPassword(password, record) {
  if (!record || !record.salt || !record.hash) return false;
  const candidate = await derivePassword(password, record.salt, Number(record.iterations) || PBKDF2_ITERATIONS);
  return constantTimeEqual(candidate, record.hash);
}

export function parseCookies(request) {
  const header = request.headers.get("Cookie") || "";
  const out = {};
  header.split(";").forEach((part) => {
    const index = part.indexOf("=");
    if (index < 0) return;
    const name = part.slice(0, index).trim();
    if (!name) return;
    out[name] = decodeURIComponent(part.slice(index + 1).trim());
  });
  return out;
}

export function sessionCookie(token, maxAge = SESSION_SECONDS) {
  return `${SESSION_COOKIE}=${encodeURIComponent(token)}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAge}`;
}

export function clearedCookie() {
  return `${SESSION_COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`;
}

export async function createSession(env, userId, request) {
  const token = randomToken(32);
  const id = await sha256Hex(token);
  const now = new Date();
  const expires = new Date(now.getTime() + SESSION_SECONDS * 1000);
  await env.DB.prepare(
    "INSERT INTO sessions (id, user_id, created_at, expires_at, user_agent) VALUES (?, ?, ?, ?, ?)"
  )
    .bind(id, userId, now.toISOString(), expires.toISOString(), (request.headers.get("user-agent") || "").slice(0, 200))
    .run();
  return token;
}

export async function currentSession(request, env) {
  const token = parseCookies(request)[SESSION_COOKIE];
  if (!token || token.length < 20) return null;
  const id = await sha256Hex(token);
  const row = await env.DB.prepare(
    "SELECT s.id AS session_id, s.expires_at, u.id AS user_id, u.name, u.phone, u.email, u.address, u.role, u.disabled FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.id = ?"
  )
    .bind(id)
    .first();
  if (!row) return null;
  if (new Date(row.expires_at).getTime() < Date.now()) {
    await env.DB.prepare("DELETE FROM sessions WHERE id = ?").bind(id).run();
    return null;
  }
  if (row.disabled) return null;
  return {
    sessionId: row.session_id,
    user: {
      id: row.user_id,
      name: row.name,
      phone: row.phone,
      email: row.email,
      address: row.address,
      role: row.role
    }
  };
}

const RESTAURANT_ROLES = ["owner", "admin"];
// الكاشير بيدخل شاشة الكاشير بس: الطلبات والطباعة والمرتجع.
const CASHIER_ROLES = ["owner", "admin", "cashier"];

// صاحب المطعم (owner) وحساب المالك اللي فوقه (admin) بيدخلوا اللوحة.
export async function ownerSession(request, env) {
  const session = await currentSession(request, env);
  if (!session) return { error: fail("محتاج تسجل الدخول الأول.", 401) };
  if (RESTAURANT_ROLES.indexOf(session.user.role) < 0) {
    return { error: fail("الحساب ده مش حساب صاحب المطعم.", 403) };
  }
  return { session };
}

// شاشة الكاشير: صاحب المطعم وحساب الكاشير.
export async function cashierSession(request, env) {
  const session = await currentSession(request, env);
  if (!session) return { error: fail("محتاج تسجل الدخول الأول.", 401) };
  if (CASHIER_ROLES.indexOf(session.user.role) < 0) {
    return { error: fail("الحساب ده مش حساب كاشير.", 403) };
  }
  return { session };
}

// صفحة التحكم المخفية: حساب المالك بس.
export async function adminSession(request, env) {
  const session = await currentSession(request, env);
  if (!session) return { error: fail("محتاج تسجل الدخول الأول.", 401) };
  if (session.user.role !== "admin") return { error: fail("الصفحة دي لحساب المالك بس.", 403) };
  return { session };
}

export function isTrustedPost(request) {
  const method = request.method.toUpperCase();
  if (method === "GET" || method === "HEAD") return true;
  if (request.headers.get("x-bonde") !== "1") return false;
  const type = (request.headers.get("content-type") || "").toLowerCase();
  return type.indexOf("application/json") === 0;
}

export async function readJson(request) {
  try {
    const data = await request.json();
    return data && typeof data === "object" ? data : {};
  } catch (error) {
    return null;
  }
}

export function clientKey(request) {
  const ip = request.headers.get("cf-connecting-ip") || "unknown";
  return ip;
}

export async function tooManyAttempts(env, key, limit, windowSeconds) {
  const since = Date.now() - windowSeconds * 1000;
  const row = await env.DB.prepare("SELECT COUNT(*) AS count FROM login_attempts WHERE key = ? AND at > ?")
    .bind(key, since)
    .first();
  return (row ? Number(row.count) : 0) >= limit;
}

export async function noteAttempt(env, key) {
  const now = Date.now();
  await env.DB.prepare("INSERT INTO login_attempts (key, at) VALUES (?, ?)").bind(key, now).run();
  await env.DB.prepare("DELETE FROM login_attempts WHERE at < ?").bind(now - 1000 * 60 * 60 * 24).run();
}

export async function clearAttempts(env, key) {
  await env.DB.prepare("DELETE FROM login_attempts WHERE key = ?").bind(key).run();
}

export function text(value, max) {
  if (typeof value !== "string") return "";
  return value.trim().slice(0, max);
}

export function intOrNull(value) {
  const number = Number(value);
  if (!isFinite(number)) return null;
  return Math.round(number);
}

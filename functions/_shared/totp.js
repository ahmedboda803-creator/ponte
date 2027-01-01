// تحقق بخطوتين (TOTP) — مجاني وبدون SMS، بيتقرأ من تطبيق Authenticator.
// RFC 6238: HMAC-SHA1، ٦ أرقام، كل ٣٠ ثانية.

const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

export function base32Encode(bytes) {
  let bits = 0;
  let value = 0;
  let out = "";
  for (let i = 0; i < bytes.length; i += 1) {
    value = (value << 8) | bytes[i];
    bits += 8;
    while (bits >= 5) {
      out += ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) out += ALPHABET[(value << (5 - bits)) & 31];
  return out;
}

export function base32Decode(input) {
  const clean = String(input || "").toUpperCase().replace(/[^A-Z2-7]/g, "");
  let bits = 0;
  let value = 0;
  const out = [];
  for (let i = 0; i < clean.length; i += 1) {
    const index = ALPHABET.indexOf(clean[i]);
    if (index < 0) continue;
    value = (value << 5) | index;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return new Uint8Array(out);
}

export function randomSecret() {
  const bytes = new Uint8Array(20);
  crypto.getRandomValues(bytes);
  return base32Encode(bytes);
}

async function hmacSha1(keyBytes, message) {
  const key = await crypto.subtle.importKey("raw", keyBytes, { name: "HMAC", hash: "SHA-1" }, false, ["sign"]);
  const signature = await crypto.subtle.sign("HMAC", key, message);
  return new Uint8Array(signature);
}

export async function hotp(secret, counter) {
  const buffer = new Uint8Array(8);
  let value = counter;
  for (let i = 7; i >= 0; i -= 1) {
    buffer[i] = value & 255;
    value = Math.floor(value / 256);
  }
  const mac = await hmacSha1(base32Decode(secret), buffer);
  const offset = mac[mac.length - 1] & 15;
  const binary = ((mac[offset] & 127) << 24)
    | (mac[offset + 1] << 16)
    | (mac[offset + 2] << 8)
    | mac[offset + 3];
  return String(binary % 1000000).padStart(6, "0");
}

// بنقبل الكود الحالي والكود اللي قبله وبعده، عشان فرق الساعة بين الموبايل والسيرفر.
export async function verifyTotp(secret, code, atMs, window) {
  const clean = String(code || "").replace(/[^0-9]/g, "");
  if (clean.length !== 6) return false;
  const step = Math.floor((atMs || Date.now()) / 1000 / 30);
  const span = typeof window === "number" ? window : 1;
  for (let offset = -span; offset <= span; offset += 1) {
    const candidate = await hotp(secret, step + offset);
    if (candidate === clean) return true;
  }
  return false;
}

export function otpauthUri(secret, accountLabel, issuer) {
  const name = String(issuer || "BONTE") + ":" + String(accountLabel || "");
  const params = [
    "secret=" + secret,
    "issuer=" + encodeURIComponent(issuer || "BONTE"),
    "algorithm=SHA1",
    "digits=6",
    "period=30"
  ].join("&");
  return "otpauth://totp/" + encodeURIComponent(name) + "?" + params;
}

// أكواد استرجاع: حروف وأرقام من غير اللي بيتلخبط (0/O و 1/I).
const RECOVERY_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export function recoveryCode() {
  const bytes = new Uint8Array(10);
  crypto.getRandomValues(bytes);
  let out = "";
  for (let i = 0; i < bytes.length; i += 1) out += RECOVERY_ALPHABET[bytes[i] % RECOVERY_ALPHABET.length];
  return out.slice(0, 5) + "-" + out.slice(5);
}

export function normalizeRecovery(code) {
  return String(code || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
}

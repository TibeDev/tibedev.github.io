const AUTHORIZE_URL = "https://github.com/login/oauth/authorize";
const TOKEN_URL = "https://github.com/login/oauth/access_token";
const USER_URL = "https://api.github.com/user";
const OAUTH_TYPE = "tibedev-editor-oauth";
const ALLOWED_ORIGINS = new Set([
  "https://tibedev.github.io",
  "http://localhost:8080",
  "http://127.0.0.1:8080",
]);
const STATE_PATTERN = /^[a-f0-9]{32,128}$/;
const NONCE_PATTERN = /^[a-f0-9]{32}$/;
const NONCE_COOKIE = "editor_oauth_nonce";

const encoder = new TextEncoder();
const decoder = new TextDecoder();

function randomHex(bytes = 16) {
  const buffer = new Uint8Array(bytes);
  crypto.getRandomValues(buffer);
  return Array.from(buffer, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

function toBase64Url(bytes) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(value) {
  const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
  const padded = normalized + "=".repeat((4 - (normalized.length % 4)) % 4);
  const binary = atob(padded);
  return Uint8Array.from(binary, (character) => character.charCodeAt(0));
}

function safeEqual(left, right) {
  if (typeof left !== "string" || typeof right !== "string" || left.length !== right.length) return false;
  let difference = 0;
  for (let index = 0; index < left.length; index += 1) {
    difference |= left.charCodeAt(index) ^ right.charCodeAt(index);
  }
  return difference === 0;
}

async function hmac(secret, message) {
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  return toBase64Url(new Uint8Array(await crypto.subtle.sign("HMAC", key, encoder.encode(message))));
}

async function createState(secret, payload) {
  const encoded = toBase64Url(encoder.encode(JSON.stringify(payload)));
  return `${encoded}.${await hmac(secret, encoded)}`;
}

async function readState(secret, signed) {
  if (typeof signed !== "string" || signed.length > 2048) return null;
  const parts = signed.split(".");
  if (parts.length !== 2 || !parts[0] || !parts[1]) return null;
  const expected = await hmac(secret, parts[0]);
  if (!safeEqual(parts[1], expected)) return null;
  let payload;
  try {
    payload = JSON.parse(decoder.decode(fromBase64Url(parts[0])));
  } catch {
    return null;
  }
  if (
    !payload ||
    typeof payload.origin !== "string" ||
    typeof payload.state !== "string" ||
    typeof payload.nonce !== "string" ||
    typeof payload.exp !== "number"
  ) {
    return null;
  }
  if (payload.exp < Date.now() || payload.exp > Date.now() + 15 * 60 * 1000) return null;
  if (!ALLOWED_ORIGINS.has(payload.origin)) return null;
  if (!STATE_PATTERN.test(payload.state) || !NONCE_PATTERN.test(payload.nonce)) return null;
  return payload;
}

function getCookie(request, name) {
  const header = request.headers.get("Cookie") || "";
  for (const part of header.split(";")) {
    const separator = part.indexOf("=");
    if (separator === -1) continue;
    if (part.slice(0, separator).trim() === name) return part.slice(separator + 1).trim();
  }
  return null;
}

function nonceCookie(value, maxAge, secure) {
  return `${NONCE_COOKIE}=${value}; Path=/callback; HttpOnly; ${secure ? "Secure; " : ""}SameSite=Lax; Max-Age=${maxAge}`;
}

function safeJsonForScript(value) {
  return JSON.stringify(value)
    .replace(/</g, "\\u003c")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
}

function htmlResponse(body, status, headers = {}) {
  return new Response(body, {
    status,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store",
      "Referrer-Policy": "no-referrer",
      "X-Content-Type-Options": "nosniff",
      ...headers,
    },
  });
}

function errorPage(message, status = 400) {
  return htmlResponse(
    `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>GitHub login failed</title></head><body><p>${message}</p></body></html>`,
    status,
    { "Content-Security-Policy": "default-src 'none'; base-uri 'none'; form-action 'none'" }
  );
}

function callbackPage(payload, data, secure) {
  const nonce = randomHex(16);
  const message = safeJsonForScript({
    type: OAUTH_TYPE,
    state: payload.state,
    ...data,
  });
  const target = safeJsonForScript(payload.origin);
  const csp = `default-src 'none'; script-src 'nonce-${nonce}'; style-src 'nonce-${nonce}'; base-uri 'none'; form-action 'none'`;
  const status = data.token ? "GitHub connected. Closing this window…" : "Returning to the editor…";
  const fallback = data.token ? "GitHub connected. You can close this window." : "Login failed. You can close this window.";
  const body = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>GitHub login</title>
<style nonce="${nonce}">html,body{height:100%;margin:0}body{display:flex;align-items:center;justify-content:center;background:#f5f3ee;color:#141310;font:500 14px/1.5 system-ui,sans-serif}p{padding:20px;text-align:center}</style>
</head>
<body>
<p id="status">${status}</p>
<script nonce="${nonce}">
(() => {
  const data = ${message};
  const target = ${target};
  try {
    if (window.opener && !window.opener.closed) {
      window.opener.postMessage(data, target);
      setTimeout(() => window.close(), 500);
      return;
    }
  } catch {}
  document.getElementById("status").textContent = ${safeJsonForScript(fallback)};
})();
</script>
</body>
</html>`;
  return htmlResponse(body, 200, {
    "Content-Security-Policy": csp,
    "Set-Cookie": nonceCookie("", 0, secure),
  });
}

function callbackError(payload, message, secure) {
  return callbackPage(payload, { error: message }, secure);
}

async function handleLogin(request, env, url) {
  if (!env.GITHUB_CLIENT_ID || !env.GITHUB_CLIENT_SECRET) {
    return new Response("GitHub login is not configured.", { status: 500 });
  }
  const origin = url.searchParams.get("origin") || "";
  const state = url.searchParams.get("state") || "";
  if (!ALLOWED_ORIGINS.has(origin) || !STATE_PATTERN.test(state)) {
    return errorPage("Invalid login request. Open the editor and try again.");
  }
  const nonce = randomHex(16);
  const signedState = await createState(env.GITHUB_CLIENT_SECRET, {
    origin,
    state,
    nonce,
    exp: Date.now() + 10 * 60 * 1000,
  });
  const authorize = new URL(AUTHORIZE_URL);
  authorize.searchParams.set("client_id", env.GITHUB_CLIENT_ID);
  authorize.searchParams.set("redirect_uri", `${url.origin}/callback`);
  authorize.searchParams.set("scope", "read:user public_repo");
  authorize.searchParams.set("state", signedState);
  authorize.searchParams.set("allow_signup", "false");
  return new Response(null, {
    status: 302,
    headers: {
      Location: authorize.toString(),
      "Cache-Control": "no-store",
      "Referrer-Policy": "no-referrer",
      "Set-Cookie": nonceCookie(nonce, 600, url.protocol === "https:"),
    },
  });
}

async function handleCallback(request, env, url) {
  const secure = url.protocol === "https:";
  if (!env.GITHUB_CLIENT_ID || !env.GITHUB_CLIENT_SECRET) {
    return errorPage("GitHub login is not configured.", 500);
  }
  const signed = url.searchParams.get("state") || "";
  const payload = await readState(env.GITHUB_CLIENT_SECRET, signed);
  if (!payload) {
    return errorPage("Login could not be verified. Close this window and try again.", 400);
  }
  const cookieNonce = getCookie(request, NONCE_COOKIE);
  if (!cookieNonce || !safeEqual(cookieNonce, payload.nonce)) {
    return callbackError(payload, "Login session expired. Close this window and try again.", secure);
  }
  if (url.searchParams.get("error")) {
    return callbackError(payload, "GitHub login was cancelled.", secure);
  }
  const code = url.searchParams.get("code") || "";
  if (!code) {
    return callbackError(payload, "GitHub did not return a login code. Try again.", secure);
  }

  let token = "";
  try {
    const tokenResponse = await fetch(TOKEN_URL, {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
        "User-Agent": "tibedev-editor-oauth",
      },
      body: JSON.stringify({
        client_id: env.GITHUB_CLIENT_ID,
        client_secret: env.GITHUB_CLIENT_SECRET,
        code,
        redirect_uri: `${url.origin}/callback`,
      }),
    });
    const tokenData = await tokenResponse.json().catch(() => null);
    if (!tokenResponse.ok || !tokenData || typeof tokenData.access_token !== "string" || !tokenData.access_token) {
      return callbackError(payload, "GitHub login failed. Close this window and try again.", secure);
    }
    token = tokenData.access_token;
  } catch {
    return callbackError(payload, "Could not reach GitHub. Close this window and try again.", secure);
  }

  let login = "";
  try {
    const userResponse = await fetch(USER_URL, {
      headers: {
        Accept: "application/vnd.github+json",
        Authorization: `Bearer ${token}`,
        "User-Agent": "tibedev-editor-oauth",
        "X-GitHub-Api-Version": "2022-11-28",
      },
    });
    if (!userResponse.ok) {
      return callbackError(payload, "Could not verify the GitHub account. Try again.", secure);
    }
    const user = await userResponse.json().catch(() => null);
    login = String(user?.login || "");
  } catch {
    return callbackError(payload, "Could not verify the GitHub account. Try again.", secure);
  }

  if (login.toLowerCase() !== "tibedev") {
    return callbackError(payload, "Only the TibeDev GitHub account can open this editor.", secure);
  }
  return callbackPage(payload, { token }, secure);
}

function nodeRequest(request) {
  const protocol = String(request.headers["x-forwarded-proto"] || "https").split(",")[0].trim();
  const host = String(request.headers["x-forwarded-host"] || request.headers.host || "").split(",")[0].trim();
  const url = new URL(request.url || "/", `${protocol}://${host}`);
  const headers = new Headers();
  for (const [name, value] of Object.entries(request.headers)) {
    if (typeof value === "string") headers.set(name, value);
    else if (Array.isArray(value)) headers.set(name, value.join(", "));
  }
  return new Request(url, { method: request.method, headers });
}

async function sendNodeResponse(response, result) {
  result.statusCode = response.status;
  const cookies = typeof response.headers.getSetCookie === "function" ? response.headers.getSetCookie() : [];
  response.headers.forEach((value, name) => {
    if (name.toLowerCase() !== "set-cookie") result.setHeader(name, value);
  });
  if (cookies.length) result.setHeader("Set-Cookie", cookies);
  result.end(await response.text());
}

export function createHandler(name) {
  return async (request, result) => {
    try {
      if (request.method !== "GET") {
        result.statusCode = 405;
        result.setHeader("Allow", "GET");
        result.setHeader("Content-Type", "text/plain; charset=utf-8");
        result.end("Method not allowed");
        return;
      }
      const webRequest = nodeRequest(request);
      const url = new URL(webRequest.url);
      const env = process.env;
      let response;
      if (name === "login") response = await handleLogin(webRequest, env, url);
      else if (name === "callback") response = await handleCallback(webRequest, env, url);
      else response = new Response("TibeDev editor OAuth service.", { headers: { "Content-Type": "text/plain; charset=utf-8" } });
      await sendNodeResponse(response, result);
    } catch {
      result.statusCode = 500;
      result.setHeader("Content-Type", "text/plain; charset=utf-8");
      result.end("GitHub login failed.");
    }
  };
}

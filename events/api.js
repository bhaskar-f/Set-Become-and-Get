const local = ["localhost", "127.0.0.1"].includes(location.hostname);
export const API = local ? "http://localhost:3000/api" : "https://api.setbget.in/api";
export const signInUrl = `${API}/auth/google?from=event`;

export class ApiError extends Error { constructor(status, code, message) { super(message); this.status = status; this.code = code; } }
async function send(path, { method = "GET", body, account = true, timeout = 15000 } = {}) {
  let response;
  try {
    response = await fetch(API + path, { method, credentials: account ? "include" : "omit", headers: method === "GET" ? {} : { "Content-Type": "application/json" }, body: method === "GET" ? undefined : JSON.stringify(body || {}), signal: AbortSignal.timeout?.(timeout) });
  } catch { throw new ApiError(0, "OFFLINE", "No connection. Check your internet and try again."); }
  const data = await response.json().catch(() => null);
  if (!response.ok) throw new ApiError(response.status, data?.error?.code || "ERROR", data?.error?.message || "Something went wrong. Try again.");
  return data.data;
}
let refreshing;
/** Calls the API; when the short sign-in has run out it is renewed once and the call repeated. */
export async function api(path, options = {}) {
  try { return await send(path, options); } catch (error) {
    if (error.status !== 401 || options.account === false) throw error;
    refreshing ||= send("/auth/refresh", { method: "POST" }).finally(() => { refreshing = null; });
    await refreshing;
    return send(path, options);
  }
}
// The server's clock runs the event. A wrong clock on someone's phone changes nothing.
let ahead = 0, best = Infinity;
export function setClock(serverNow, sentAt) { const trip = Date.now() - sentAt; if (trip <= best + 50) { best = Math.min(best, trip); ahead = serverNow + trip / 2 - Date.now(); } }
export const now = () => Date.now() + ahead;

const escape = (value) => String(value ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
class Safe { constructor(text) { this.text = text; } toString() { return this.text; } }
const part = (value) => (value instanceof Safe ? value.text : Array.isArray(value) ? value.map(part).join("") : value === false || value == null ? "" : escape(value));
/** Builds HTML with every inserted value escaped, unless it was itself built here. */
export const html = (strings, ...values) => new Safe(strings.reduce((out, text, i) => out + text + (i < values.length ? part(values[i]) : ""), ""));
const zone = { timeZone: "Asia/Kolkata" };
export const clock = (value) => new Intl.DateTimeFormat("en-IN", { ...zone, hour: "numeric", minute: "2-digit" }).format(new Date(value)).replace(":00", "").toLowerCase();
export const day = (value) => new Intl.DateTimeFormat("en-IN", { ...zone, day: "numeric", month: "long" }).format(new Date(value));

// Only the cookie is shared. Each tab keeps its own access JWT in this module.
let active;
let pending;
let locked = false;
let lastActivity = 0;
let retryAfter = 0;
let generation = 0;
const channel = typeof window !== 'undefined' && window.BroadcastChannel
  ? new BroadcastChannel('cell-cited-session') : null;
const signal = name => window.dispatchEvent(new Event('session-' + name));
const serial = fn => navigator.locks?.request
  ? navigator.locks.request('cell-cited-cookie', fn) : fn();
const error = (message, status) => Object.assign(new Error(message), { status });
const identity = user => [user.id, user.role, user.laboratory?._id].join('/');
const deadline = data => Date.now() +
  Math.min(Date.parse(data.idleUntil), Date.parse(data.expiresAt)) - Date.parse(data.serverTime);

export function lock() {
  if (!active || locked) return;
  locked = true;
  generation++;
  active.token = null;
  signal('lock');
}

function end() {
  generation++;
  active = null;
  locked = false;
  signal('end');
}

if (channel) channel.onmessage = ({ data }) => {
  if (!active) return;
  if (data.type === 'logout') return end();
  if (data.type === 'login' && data.sessionId !== active.sessionId) {
    lock();
    // Only resume if the server confirms the same user, lab and role.
    const epoch = generation;
    serial(async () => {
      if (generation !== epoch || !locked) return;
      const result = await auth('refresh');
      if (generation !== epoch || result.sessionId !== data.sessionId) return;
      accept(result);
      window.dispatchEvent(new CustomEvent('session-resume', { detail: result.user }));
    }).catch(() => { /* Another identity or no session. Keep this workspace locked. */ });
  }
  if (data.type === 'activity' && data.sessionId === active.sessionId) {
    active.until = Math.max(active.until, data.until);
    lastActivity = Date.now();
  }
};

async function auth(path, body = {}, token) {
  const res = await globalThis.fetch('/api/v1/auth/' + path, {
    method: 'POST', credentials: 'same-origin', cache: 'no-store',
    headers: { 'Content-Type': 'application/json', 'X-Session-Request': '1',
      ...(token && { Authorization: 'Bearer ' + token }) },
    body: JSON.stringify(body),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok || !json.data) throw error(json.message || 'Session service unavailable', res.status);
  return json.data;
}

function accept(data) {
  if (active && identity(active.user) !== identity(data.user)) {
    lock();
    throw error('Account or permissions changed. Discard this workspace to continue.', 401);
  }
  active = { user: data.user, sessionId: data.sessionId, token: data.token, until: deadline(data),
    renewAt: Date.now() + data.accessSeconds * 900 };
  locked = false;
  retryAfter = 0;
  return data;
}

export function login(username, password, expectedUserId) {
  return serial(async () => {
    const data = await auth('login', { username, password, expectedUserId });
    generation++;
    accept(data);
    lastActivity = Date.now();
    channel?.postMessage({ type: 'login', sessionId: active.sessionId });
    return data;
  });
}

export function restore() {
  if (locked) return Promise.reject(error('Session locked', 401));
  if (!pending) {
    const epoch = generation;
    pending = serial(async () => {
      if (epoch !== generation) throw error('Session changed', 401);
      const data = await auth('refresh');
      if (epoch !== generation) throw error('Session changed', 401);
      return accept(data);
    }).catch(err => {
      if (epoch === generation && err.status === 401) lock();
      retryAfter = Date.now() + 15000;
      throw err;
    }).finally(() => { pending = null; });
  }
  return pending;
}

export async function logout(all = false) {
  if (all) {
    check();
    if (pending || active.renewAt <= Date.now()) await restore();
  }
  return serial(async () => {
    await auth(all ? 'logout-all' : 'logout', {}, active?.token);
    channel?.postMessage({ type: 'logout' });
    end();
  });
}

function check() {
  if (active?.until <= Date.now()) lock();
  if (!active || locked) throw error('Please sign in again', 401);
}

export async function sessionFetch(url, init = {}) {
  if (url.endsWith('/auth/forget-password') ||
      (url.endsWith('/auth/password-reset') && JSON.parse(init.body).otp)) {
    return globalThis.fetch(url, init);
  }
  check();
  const epoch = generation;
  if (pending || active.renewAt <= Date.now()) await restore();
  const send = async () => {
    check();
    if (generation !== epoch) throw error('Session changed', 401);
    const token = active.token;
    const res = await globalThis.fetch(url, { ...init, credentials: 'same-origin',
      headers: { ...init.headers, Authorization: 'Bearer ' + token } });
    return { res, token };
  };
  let { res, token } = await send();
  // Only authentication middleware can emit this before a handler runs.
  if (res.status === 401 && res.headers.get('X-Access-Expired') === '1') {
    if (active?.token === token) await restore();
    ({ res } = await send());
  }
  if (res.status === 401 && epoch === generation) lock();
  return res;
}

export function monitor() {
  const tick = () => {
    if (!active || locked) return;
    if (active.until <= Date.now()) return lock();
    if (!document.hidden && active.renewAt <= Date.now() && Date.now() >= retryAfter) {
      restore().catch(() => {});
    }
  };
  const activity = async event => {
    if (!event.isTrusted || document.hidden || !active || locked || Date.now() - lastActivity < 30000) return;
    lastActivity = Date.now();
    const current = active.sessionId;
    try {
      const res = await sessionFetch('/api/v1/auth/activity', { method: 'POST' });
      if (!res.ok) return;
      const { data } = await res.json();
      if (current !== active?.sessionId) return;
      active.until = deadline(data);
      channel?.postMessage({ type: 'activity', sessionId: current, until: active.until });
    } catch { /* A network error is not a logout. */ }
  };
  const events = ['pointerdown', 'keydown', 'wheel', 'touchstart', 'input'];
  events.forEach(name => window.addEventListener(name, activity, { passive: true, capture: true }));
  document.addEventListener('visibilitychange', tick);
  const timer = setInterval(tick, 1000);
  return () => {
    clearInterval(timer);
    events.forEach(name => window.removeEventListener(name, activity, true));
    document.removeEventListener('visibilitychange', tick);
  };
}

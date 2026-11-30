// Shared helpers used by every page
const API = {
  token: () => localStorage.getItem('token'),
  user: () => JSON.parse(localStorage.getItem('user') || 'null'),
  saveLogin(data) {
    localStorage.setItem('token', data.token);
    localStorage.setItem('user', JSON.stringify(data.user));
  },
  logout() {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    location.href = '/';
  },
  async request(method, url, body) {
    const headers = { 'Content-Type': 'application/json' };
    if (API.token()) headers.Authorization = 'Bearer ' + API.token();
    const res = await fetch(url, { method, headers, body: body ? JSON.stringify(body) : undefined });
    const data = await res.json().catch(() => ({}));
    if (res.status === 401 && API.token()) { API.logout(); }
    if (!res.ok) throw new Error(data.error || 'Request failed');
    return data;
  },
  get: (url) => API.request('GET', url),
  post: (url, body) => API.request('POST', url, body || {}),
  put: (url, body) => API.request('PUT', url, body || {}),
};

// Escape text before putting it into HTML (prevents XSS from names, UPI IDs, etc.)
function esc(v) {
  return String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function rupees(paise) { return '₹' + (Number(paise) / 100).toFixed(2); }
function when(d) { return d ? new Date(d).toLocaleString('en-IN') : ''; }

function showMsg(el, text, ok) {
  el.textContent = text;
  el.className = 'msg ' + (ok ? 'ok' : 'err');
}

// Redirect if the wrong kind of user opens a page
function guard(role) {
  const u = API.user();
  if (!u || !API.token()) { location.href = '/'; return null; }
  if (role && u.role !== role) { location.href = u.role === 'admin' ? '/admin.html' : '/dashboard.html'; return null; }
  return u;
}

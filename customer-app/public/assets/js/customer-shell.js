// Customer app layout: bottom tab bar + login guard
const API = createApi('customer');

function customerShell(active) {
  if (!API.requireLogin()) return false;
  const tabs = [
    ['home', '/home', 'Home'], ['rewards', '/rewards', 'Rewards'], ['scan', '/scan', 'Scan'],
    ['history', '/history', 'History'], ['profile', '/profile', 'Profile'],
  ];
  const nav = document.createElement('nav');
  nav.className = 'c-nav';
  nav.innerHTML = tabs.map(([key, href, label]) => key === 'scan'
    ? `<a href="${href}" class="scan-btn ${active === key ? 'active' : ''}"><span class="ring">${icon('scan')}</span>${label}</a>`
    : `<a href="${href}" class="${active === key ? 'active' : ''}">${icon(key === 'rewards' ? 'gift' : key)}${label}</a>`).join('');
  document.body.appendChild(nav);
  return true;
}

function topBar(title, subtitle) {
  const u = API.user() || {};
  return `<div class="c-top"><div><div class="hello">${esc(subtitle || '')}</div><div class="name">${esc(title)}</div></div>
    <a href="/profile" class="avatar">${esc(initials(u.name))}</a></div>`;
}

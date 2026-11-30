// Owner portal layout: sidebar + top bar + login guard
const API = createApi('admin');

function adminShell(active, title, subtitle = '', actions = '') {
  if (!API.requireLogin()) return null;
  const u = API.user() || {};
  const link = (key, href, ic, label) => `<a href="${href}" class="${active === key ? 'active' : ''}">${icon(ic)}${label}</a>`;
  document.getElementById('root').innerHTML = `
  <div class="a-layout">
    <aside class="a-side" id="side">
      <div class="brand"><span class="logo-mark">${icon('gift')}</span><div>${BRAND}<small>Owner portal</small></div></div>
      <nav>
        ${link('dashboard', '/', 'grid', 'Dashboard')}
        <div class="grp">Rewards</div>
        ${link('products', '/products', 'box', 'Products')}
        ${link('batches', '/batches', 'qr', 'QR codes')}
        ${link('vouchers', '/vouchers', 'ticket', 'Discount vouchers')}
        <div class="grp">Monitor</div>
        ${link('customers', '/customers', 'users', 'Customers')}
        ${link('activity', '/activity', 'shield', 'Scan activity')}
        <div class="grp">System</div>
        ${link('settings', '/settings', 'settings', 'Settings')}
      </nav>
      <div class="me"><div class="avatar">${esc(initials(u.name))}</div>
        <div class="who"><b>${esc(u.name || 'Owner')}</b><span class="muted small">${esc(u.email || '')}</span></div>
        <button id="logout" title="Sign out">${icon('logout')}</button></div>
    </aside>
    <main class="a-main">
      <header class="a-top">
        <div style="display:flex;align-items:center;gap:10px"><button class="menu-btn" id="menu">${icon('menu')}</button>
          <div><h1>${esc(title)}</h1>${subtitle ? `<div class="crumb">${esc(subtitle)}</div>` : ''}</div></div>
        <div>${actions}</div>
      </header>
      <section class="a-content" id="content"></section>
    </main>
  </div>`;
  document.getElementById('logout').addEventListener('click', API.logout);
  document.getElementById('menu').addEventListener('click', () => document.getElementById('side').classList.toggle('open'));
  return document.getElementById('content');
}

function table(headers, rowsHtml, emptyText = 'Nothing here yet') {
  return `<div class="table-wrap"><table><thead><tr>${headers.map((h) => `<th>${h}</th>`).join('')}</tr></thead>
    <tbody>${rowsHtml || `<tr><td colspan="${headers.length}" class="empty">${esc(emptyText)}</td></tr>`}</tbody></table></div>`;
}

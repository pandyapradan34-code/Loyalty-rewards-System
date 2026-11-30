const content = adminShell('customers', 'Customers', 'Customers with many failed scans are listed first – they may be guessing codes');
if (content) {
  content.innerHTML = '<div class="card" id="list"></div>';
  async function load() {
    const rows = await API.get('/api/admin/customers');
    document.getElementById('list').innerHTML = `<div class="card-head"><h3>${rows.length} customers</h3></div>` +
      table(['Customer', 'Contact', 'Points', 'Products scanned', 'Failed scans (24h)', 'Status', ''], rows.map((c) => `<tr>
        <td><div style="display:flex;gap:10px;align-items:center"><div class="avatar">${esc(initials(c.name))}</div><div><b>${esc(c.name)}</b><div class="muted small">Joined ${esc(day(c.created_at))}</div></div></div></td>
        <td>${esc(c.email)}<div class="muted small">${esc(c.phone || '')}</div></td>
        <td><b>${num(c.points)}</b></td><td>${num(c.scans)}</td>
        <td>${c.failed_24h >= 5 ? `<span class="badge bad">${icon('alert')} ${num(c.failed_24h)}</span>` : num(c.failed_24h)}</td>
        <td>${c.is_blocked ? badge('BLOCKED') : '<span class="badge ok">Active</span>'}</td>
        <td style="text-align:right"><button class="btn sm ${c.is_blocked ? 'ghost' : 'danger'}" data-id="${c.id}" data-block="${c.is_blocked ? 0 : 1}" data-name="${esc(c.name)}">${c.is_blocked ? 'Unblock' : 'Block'}</button></td></tr>`).join(''), 'No customers yet');
  }
  document.getElementById('list').addEventListener('click', async (e) => {
    const b = e.target.closest('[data-id]'); if (!b) return;
    const block = b.dataset.block === '1';
    if (block && !(await openModal({ title: `Block ${b.dataset.name}?`, text: 'They will not be able to sign in, scan codes or create vouchers.', confirm: 'Block', danger: true }))) return;
    try { toast((await API.post(`/api/admin/customers/${b.dataset.id}/block`, { block })).message); load(); }
    catch (err) { toast(err.message, 'bad'); }
  });
  load().catch((e) => toast(e.message, 'bad'));
}

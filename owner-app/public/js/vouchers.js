const content = adminShell('vouchers', 'Discount vouchers', 'Customers convert points into vouchers and use them on their next purchase');
if (content) {
  let filter = 'ACTIVE';
  content.innerHTML = `
  <div class="card card-pad"><h3 style="margin-bottom:4px">Apply a voucher at billing</h3>
    <p class="muted small" style="margin-top:0">Ask the customer for their voucher code, check it, then mark it used with the invoice / order number.</p>
    <form id="lookup" class="lookup"><input class="input" name="code" placeholder="RWD-XXXX-XXXX" required>
      <button class="btn" type="submit">${icon('search')} Check</button></form>
    <div id="found" style="margin-top:16px"></div></div>
  <div class="card"><div class="card-head"><h3>All vouchers</h3>
    <div class="tabs-inline" id="tabs">${['ACTIVE', 'USED', 'EXPIRED', 'CANCELLED', ''].map((s) =>
      `<button data-s="${s}" class="${s === filter ? 'active' : ''}">${s ? s[0] + s.slice(1).toLowerCase() : 'All'}</button>`).join('')}</div></div>
    <div id="list"></div></div>`;

  const actions = (v) => v.display_status === 'ACTIVE'
    ? `<button class="btn success sm" data-use="${v.id}" data-code="${esc(v.code)}" data-amt="${esc(rupees(v.amount_paise))}">Mark used</button>
       <button class="btn ghost sm" data-cancel="${v.id}" data-code="${esc(v.code)}">Cancel</button>` : '';

  async function load() {
    const rows = await API.get('/api/admin/vouchers' + (filter ? '?status=' + filter : ''));
    document.getElementById('list').innerHTML = table(['Code', 'Customer', 'Discount', 'Status', 'Created', 'Details', ''],
      rows.map((v) => `<tr><td class="mono"><b>${esc(v.code)}</b></td>
        <td>${esc(v.name)}<div class="muted small">${esc(v.phone || v.email)}</div></td>
        <td><b>${esc(rupees(v.amount_paise))}</b><div class="muted small">${num(v.points)} pts</div></td>
        <td>${badge(v.display_status)}</td><td class="small">${esc(day(v.created_at))}</td>
        <td class="small">${v.status === 'USED' ? `Order ${esc(v.order_ref)}<br>${esc(when(v.used_at))}` : v.note ? esc(v.note) : `Valid till ${esc(day(v.expires_at))}`}</td>
        <td style="text-align:right;white-space:nowrap">${actions(v)}</td></tr>`).join(''), 'No vouchers in this list');
  }

  async function useVoucher(id, code, amt) {
    const v = await openModal({ title: `Apply ${code}`, text: `Give the customer ${amt} off this bill.`,
      fields: [{ name: 'orderRef', label: 'Invoice / order number', placeholder: 'INV-1043' }], confirm: 'Mark as used' });
    if (!v) return;
    try { toast((await API.post(`/api/admin/vouchers/${id}/use`, v)).message); document.getElementById('found').innerHTML = ''; load(); }
    catch (err) { toast(err.message, 'bad'); }
  }
  async function cancelVoucher(id, code) {
    const v = await openModal({ title: `Cancel ${code}?`, danger: true, confirm: 'Cancel voucher',
      text: 'The points will be returned to the customer.', fields: [{ name: 'note', label: 'Reason', placeholder: 'e.g. requested by customer' }] });
    if (!v) return;
    try { toast((await API.post(`/api/admin/vouchers/${id}/cancel`, v)).message); document.getElementById('found').innerHTML = ''; load(); }
    catch (err) { toast(err.message, 'bad'); }
  }

  document.getElementById('lookup').addEventListener('submit', async (e) => {
    e.preventDefault();
    const box = document.getElementById('found');
    try {
      const v = await API.get('/api/admin/vouchers/lookup/' + encodeURIComponent(e.target.code.value.trim()));
      box.innerHTML = `<div class="card card-pad" style="background:var(--bg)"><dl class="kv">
        <dt>Voucher</dt><dd class="mono">${esc(v.code)} ${badge(v.display_status)}</dd>
        <dt>Discount</dt><dd style="font-size:18px">${esc(rupees(v.amount_paise))}</dd>
        <dt>Customer</dt><dd>${esc(v.name)} · ${esc(v.phone || v.email)}</dd>
        <dt>Valid till</dt><dd>${esc(day(v.expires_at))}</dd>
        ${v.status === 'USED' ? `<dt>Used</dt><dd>${esc(when(v.used_at))} · Order ${esc(v.order_ref)}</dd>` : ''}
      </dl><div style="margin-top:14px;display:flex;gap:10px">${actions(v)}</div></div>`;
    } catch (err) { box.innerHTML = `<div class="notice" style="background:var(--bad-soft);color:var(--bad)">${icon('x')} ${esc(err.message)}</div>`; }
  });

  content.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.use) useVoucher(b.dataset.use, b.dataset.code, b.dataset.amt);
    if (b.dataset.cancel) cancelVoucher(b.dataset.cancel, b.dataset.code);
    if (b.dataset.s !== undefined && b.closest('#tabs')) {
      filter = b.dataset.s;
      document.querySelectorAll('#tabs button').forEach((x) => x.classList.toggle('active', x === b));
      load().catch((err) => toast(err.message, 'bad'));
    }
  });
  load().catch((e) => toast(e.message, 'bad'));
}

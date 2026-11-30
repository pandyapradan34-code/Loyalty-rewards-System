if (guard('admin')) {
  document.getElementById('logout').addEventListener('click', API.logout);
  const $ = (id) => document.getElementById(id);
  const badge = (s) => `<span class="badge b-${esc(s)}">${esc(s)}</span>`;

  // ----- Tabs -----
  const loaders = {
    overview: loadOverview, products: loadProducts, batches: loadBatches,
    withdrawals: loadWithdrawals, customers: loadCustomers, attempts: loadAttempts, settings: loadSettings,
  };
  $('tabs').addEventListener('click', (e) => {
    const tab = e.target.dataset.tab;
    if (!tab) return;
    document.querySelectorAll('#tabs button').forEach((b) => b.classList.toggle('active', b === e.target));
    document.querySelectorAll('main > section').forEach((s) => s.classList.toggle('hidden', s.id !== tab));
    loaders[tab]().catch((err) => alert(err.message));
  });

  // ----- Overview -----
  async function loadOverview() {
    const s = await API.get('/api/admin/stats');
    const items = [
      ['QR codes printed', s.codes.total], ['Redeemed', s.codes.redeemed], ['Unused', s.codes.active],
      ['Cancelled', s.codes.voided], ['Customers', s.customers], ['Points issued', s.pointsIssued],
      ['Points unclaimed in wallets', s.outstandingPoints], ['Pending withdrawals', `${s.pendingWithdrawals} (${s.pendingText})`],
      ['Total paid out', s.paidText], ['Failed scans (24h)', s.failedScans24h],
    ];
    $('stats').innerHTML = items.map(([l, n]) => `<div class="stat"><div class="n">${esc(n)}</div><div class="l">${esc(l)}</div></div>`).join('');
    $('daily').innerHTML = s.daily.map((d) => `<tr><td>${esc(new Date(d.day).toLocaleDateString('en-IN'))}</td><td>${esc(d.scans)}</td></tr>`).join('')
      || '<tr><td colspan="2" class="muted">No scans yet</td></tr>';
    $('byproduct').innerHTML = s.byProduct.map((p) => `<tr><td>${esc(p.name)}</td><td>${esc(p.total)}</td><td>${esc(p.redeemed || 0)}</td></tr>`).join('')
      || '<tr><td colspan="3" class="muted">No products yet</td></tr>';
  }

  // ----- Products -----
  async function loadProducts() {
    const rows = await API.get('/api/admin/products');
    $('product-list').innerHTML = rows.map((p) => `<tr>
      <td>${p.id}</td><td>${esc(p.name)}</td><td>${esc(p.sku)}</td>
      <td><input type="number" min="1" value="${esc(p.points)}" id="pts-${p.id}" style="width:80px"></td>
      <td><input type="checkbox" id="act-${p.id}" ${p.is_active ? 'checked' : ''} style="width:auto"></td>
      <td>${esc(p.codes_total)}</td><td>${esc(p.codes_redeemed)}</td>
      <td><button class="small" data-save-product="${p.id}">Save</button></td></tr>`).join('')
      || '<tr><td colspan="8" class="muted">No products yet</td></tr>';
  }
  $('product-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = e.target;
    try {
      const r = await API.post('/api/admin/products', { name: f.name.value, sku: f.sku.value, points: f.points.value });
      showMsg($('product-msg'), r.message, true); f.reset(); loadProducts();
    } catch (err) { showMsg($('product-msg'), err.message, false); }
  });
  $('product-list').addEventListener('click', async (e) => {
    const id = e.target.dataset.saveProduct;
    if (!id) return;
    try {
      const r = await API.put('/api/admin/products/' + id, { points: Number($('pts-' + id).value), isActive: $('act-' + id).checked });
      alert(r.message); loadProducts();
    } catch (err) { alert(err.message); }
  });

  // ----- Batches -----
  async function loadBatches() {
    const [products, batches] = await Promise.all([API.get('/api/admin/products'), API.get('/api/admin/batches')]);
    $('batch-product').innerHTML = products.filter((p) => p.is_active)
      .map((p) => `<option value="${p.id}">${esc(p.name)} (${esc(p.points)} pts)</option>`).join('');
    $('batch-list').innerHTML = batches.map((b) => `<tr>
      <td>#${b.id}</td><td>${esc(b.product_name)}</td><td>${esc(b.quantity)}</td><td>${esc(b.points_each)}</td>
      <td>${esc(b.redeemed)}</td><td>${esc(b.voided)}</td><td>${esc(when(b.created_at))}</td>
      <td><button class="small" data-pdf="${b.id}">PDF</button>
          <button class="small secondary" data-codes="${b.id}">Codes</button>
          <button class="small danger" data-void="${b.id}">Cancel unused</button></td></tr>`).join('')
      || '<tr><td colspan="8" class="muted">No batches yet</td></tr>';
  }
  $('batch-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = e.target;
    try {
      const r = await API.post('/api/admin/batches', { productId: Number(f.productId.value), quantity: Number(f.quantity.value), note: f.note.value });
      showMsg($('batch-msg'), r.message, true); f.reset(); loadBatches();
    } catch (err) { showMsg($('batch-msg'), err.message, false); }
  });
  $('batch-list').addEventListener('click', async (e) => {
    const { pdf, codes, void: voidId } = e.target.dataset;
    try {
      if (pdf) {
        // fetch with the auth header, then download the file
        const res = await fetch(`/api/admin/batches/${pdf}/pdf`, { headers: { Authorization: 'Bearer ' + API.token() } });
        if (!res.ok) throw new Error('Could not create PDF');
        const url = URL.createObjectURL(await res.blob());
        const a = document.createElement('a');
        a.href = url; a.download = `qr-batch-${pdf}.pdf`; a.click();
        URL.revokeObjectURL(url);
      } else if (codes) {
        const rows = await API.get(`/api/admin/batches/${codes}/codes`);
        $('codes-card').classList.remove('hidden');
        $('codes-title').textContent = `Codes in batch #${codes}`;
        $('code-list').innerHTML = rows.map((c) => `<tr><td><code>${esc(c.code)}</code></td><td>${badge(c.status)}</td>
          <td>${esc(c.points)}</td><td>${esc(c.redeemed_by || '')}</td><td>${esc(when(c.redeemed_at))}</td></tr>`).join('');
      } else if (voidId) {
        if (!confirm('Cancel ALL unused codes in this batch? Customers will no longer be able to redeem them.')) return;
        const r = await API.post(`/api/admin/batches/${voidId}/void`);
        alert(r.message); loadBatches();
      }
    } catch (err) { alert(err.message); }
  });

  // ----- Withdrawals -----
  async function loadWithdrawals() {
    const status = $('wd-filter').value;
    const rows = await API.get('/api/admin/withdrawals' + (status ? '?status=' + status : ''));
    $('wd-list').innerHTML = rows.map((w) => `<tr>
      <td>${w.id}</td><td>${esc(w.name)}<div class="muted">${esc(w.email)}</div></td><td>${esc(w.points)}</td>
      <td><b>${esc(rupees(w.amount_paise))}</b></td><td>${esc(w.upi_id)}</td><td>${badge(w.status)}</td>
      <td>${esc(when(w.created_at))}</td>
      <td>${w.status === 'PENDING'
        ? `<button class="small" data-approve="${w.id}">Mark paid</button> <button class="small danger" data-reject="${w.id}">Reject</button>`
        : esc(w.payment_ref || w.admin_note || '')}</td></tr>`).join('')
      || '<tr><td colspan="8" class="muted">Nothing here</td></tr>';
  }
  $('wd-filter').addEventListener('change', loadWithdrawals);
  $('wd-list').addEventListener('click', async (e) => {
    const { approve, reject } = e.target.dataset;
    try {
      if (approve) {
        const ref = prompt('Enter the UPI transaction reference number:');
        if (!ref) return;
        alert((await API.post(`/api/admin/withdrawals/${approve}/approve`, { paymentRef: ref })).message);
      } else if (reject) {
        const note = prompt('Reason for rejecting (shown to customer). Points will be refunded.');
        if (note === null) return;
        alert((await API.post(`/api/admin/withdrawals/${reject}/reject`, { note })).message);
      } else return;
      loadWithdrawals();
    } catch (err) { alert(err.message); }
  });

  // ----- Customers -----
  async function loadCustomers() {
    const rows = await API.get('/api/admin/customers');
    $('cust-list').innerHTML = rows.map((c) => `<tr>
      <td>${esc(c.name)}</td><td>${esc(c.email)}</td><td>${esc(c.points)}</td><td>${esc(c.scans)}</td>
      <td>${c.failed_24h >= 5 ? '⚠️ ' : ''}${esc(c.failed_24h)}</td>
      <td>${c.is_blocked ? badge('BLOCKED') : 'Active'}</td>
      <td><button class="small ${c.is_blocked ? '' : 'danger'}" data-block="${c.id}" data-to="${c.is_blocked ? 0 : 1}">${c.is_blocked ? 'Unblock' : 'Block'}</button></td></tr>`).join('')
      || '<tr><td colspan="7" class="muted">No customers yet</td></tr>';
  }
  $('cust-list').addEventListener('click', async (e) => {
    const id = e.target.dataset.block;
    if (!id) return;
    try { await API.post(`/api/admin/customers/${id}/block`, { block: e.target.dataset.to === '1' }); loadCustomers(); }
    catch (err) { alert(err.message); }
  });

  // ----- Scan log -----
  async function loadAttempts() {
    const rows = await API.get('/api/admin/attempts');
    $('attempt-list').innerHTML = rows.map((a) => `<tr><td>${esc(when(a.created_at))}</td><td>${esc(a.email || '-')}</td>
      <td><code>${esc(a.code)}</code></td><td>${badge(a.result)}</td><td>${esc(a.ip || '')}</td></tr>`).join('')
      || '<tr><td colspan="5" class="muted">No scans yet</td></tr>';
  }

  // ----- Settings -----
  async function loadSettings() {
    const s = await API.get('/api/admin/settings');
    const f = $('settings-form');
    f.conversionPoints.value = s.conversion_points;
    f.conversionRupees.value = (s.conversion_paise / 100).toFixed(2);
    f.minWithdrawRupees.value = (s.min_withdraw_paise / 100).toFixed(2);
    f.defaultProductPoints.value = s.default_product_points;
  }
  $('settings-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = e.target;
    try {
      const r = await API.put('/api/admin/settings', {
        conversionPoints: Number(f.conversionPoints.value), conversionRupees: Number(f.conversionRupees.value),
        minWithdrawRupees: Number(f.minWithdrawRupees.value), defaultProductPoints: Number(f.defaultProductPoints.value),
      });
      showMsg($('settings-msg'), r.message, true);
    } catch (err) { showMsg($('settings-msg'), err.message, false); }
  });

  loadOverview().catch((err) => alert(err.message));
}

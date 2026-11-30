if (guard('customer')) {
  let rate = { points: 1000, paise: 2000 };
  document.getElementById('logout').addEventListener('click', API.logout);

  async function load() {
    const d = await API.get('/api/customer/summary');
    rate = d.rate;
    document.getElementById('name').textContent = d.name;
    document.getElementById('points').textContent = d.points;
    document.getElementById('value').textContent = d.valueText;
    document.getElementById('rate').textContent = d.rate.text;
    document.getElementById('min').textContent = d.minWithdrawText;

    document.getElementById('history').innerHTML = d.history.map((h) => `<tr>
      <td>${esc(when(h.created_at))}</td><td><span class="badge b-${esc(h.type)}">${esc(h.type)}</span></td>
      <td>${h.points > 0 ? '+' : ''}${esc(h.points)}</td><td>${esc(h.product_name || '-')}</td></tr>`).join('')
      || '<tr><td colspan="4" class="muted">No points yet - scan your first box!</td></tr>';

    document.getElementById('withdrawals').innerHTML = d.withdrawals.map((w) => `<tr>
      <td>${esc(when(w.created_at))}</td><td>${esc(w.points)}</td><td>${esc(rupees(w.amount_paise))}</td>
      <td>${esc(w.upi_id)}</td><td><span class="badge b-${esc(w.status)}">${esc(w.status)}</span></td>
      <td>${esc(w.payment_ref || w.admin_note || '')}</td></tr>`).join('')
      || '<tr><td colspan="6" class="muted">No withdrawals yet</td></tr>';
  }

  // Live preview of how much money the typed points are worth
  const wForm = document.getElementById('withdraw-form');
  wForm.points.addEventListener('input', () => {
    const p = parseInt(wForm.points.value, 10) || 0;
    document.getElementById('preview').textContent = p ? `= ${rupees(Math.floor((p * rate.paise) / rate.points))}` : '';
  });

  document.getElementById('redeem-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const el = document.getElementById('redeem-msg');
    try {
      const r = await API.post('/api/customer/redeem', { code: e.target.code.value });
      showMsg(el, r.message, true);
      e.target.reset();
      load();
    } catch (err) { showMsg(el, err.message, false); }
  });

  wForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const el = document.getElementById('withdraw-msg');
    try {
      const r = await API.post('/api/customer/withdraw', { points: Number(wForm.points.value), upiId: wForm.upiId.value });
      showMsg(el, r.message, true);
      wForm.reset();
      document.getElementById('preview').textContent = '';
      load();
    } catch (err) { showMsg(el, err.message, false); }
  });

  load().catch((err) => alert(err.message));
}

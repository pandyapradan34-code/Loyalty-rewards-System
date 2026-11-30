const content = adminShell('settings', 'Settings', 'Control how much your reward points are worth');
if (content) {
  API.get('/api/admin/settings').then((s) => {
    content.innerHTML = `<div class="card card-pad" style="max-width:640px">
      <h3 style="margin-bottom:4px">Points value</h3>
      <p class="muted small" style="margin-top:0">Example: 1000 points = ₹20 means each point is worth 2 paise.</p>
      <form id="f">
        <div class="form-row">
          <div class="field"><label>Points</label><input class="input" name="conversionPoints" type="number" min="1" value="${s.conversion_points}" required></div>
          <div class="field"><label>= Discount (₹)</label><input class="input" name="conversionRupees" type="number" min="0.01" step="0.01" value="${(s.conversion_paise / 100).toFixed(2)}" required></div>
        </div>
        <div class="form-row" style="margin-top:14px">
          <div class="field"><label>Minimum voucher (₹)</label><input class="input" name="minConvertRupees" type="number" min="0" step="0.01" value="${(s.min_convert_paise / 100).toFixed(2)}" required></div>
          <div class="field"><label>Voucher valid for (days)</label><input class="input" name="voucherValidDays" type="number" min="1" value="${s.voucher_valid_days}" required></div>
        </div>
        <div class="field" style="margin-top:14px"><label>Default points for new products</label><input class="input" name="defaultProductPoints" type="number" min="1" value="${s.default_product_points}" required></div>
        <p class="hint">A new rate applies to new vouchers only. Existing vouchers keep their value.</p>
        <button class="btn" type="submit">Save settings</button>
      </form></div>`;
    const f = document.getElementById('f');
    f.addEventListener('submit', (e) => {
      e.preventDefault();
      const body = Object.fromEntries([...new FormData(f)].map(([k, v]) => [k, Number(v)]));
      busy(f.querySelector('button'), async () => {
        try { toast((await API.put('/api/admin/settings', body)).message); } catch (err) { toast(err.message, 'bad'); }
      });
    });
  }).catch((e) => toast(e.message, 'bad'));
}

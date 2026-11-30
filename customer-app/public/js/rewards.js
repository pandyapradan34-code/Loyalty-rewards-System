if (customerShell('rewards')) {
  const app = document.getElementById('app');

  function voucherCard(v) {
    const live = v.status === 'ACTIVE';
    const sub = live ? `Valid till ${day(v.expires_at)}`
      : v.status === 'USED' ? `Used on ${day(v.used_at)}${v.order_ref ? ' · Order ' + v.order_ref : ''}`
      : v.status === 'EXPIRED' ? `Expired on ${day(v.expires_at)}` : 'Cancelled – points returned';
    return `<div class="voucher ${live ? '' : 'inactive'}"><div class="left"><div><b>${esc(rupees(v.amount_paise))}</b><span>off</span></div></div>
      <div class="right"><div style="display:flex;justify-content:space-between;gap:8px;align-items:center">
        <div class="code">${esc(v.code)}</div>${badge(v.status)}</div>
        <div class="muted small">${esc(sub)}</div><div class="muted small">${num(v.points)} points used</div></div></div>`;
  }

  async function load() {
    const d = await API.get('/api/customer/summary');
    const canConvert = d.points >= d.minConvertPoints;
    app.innerHTML = `${topBar('Rewards', 'Turn points into discounts')}
    <div class="c-section">
      <div class="balance-card">
        <div class="label">You have</div>
        <div class="pts">${num(d.points)} <small>pts</small></div>
        <div class="worth">= ${esc(d.valueText)} discount</div>
        <div class="rate">${esc(d.rate.text)} · Minimum voucher ${esc(d.minConvertText)}</div>
      </div>
    </div>
    <div class="c-section"><div class="card card-pad">
      <h3 style="margin-bottom:4px">Get a discount voucher</h3>
      <p class="muted small" style="margin-top:0">Convert points into a voucher code. Show the code at your next purchase to get the discount. Valid for ${num(d.voucherValidDays)} days.</p>
      <form id="convert">
        <div class="field"><label>Points to convert</label>
          <input class="input" name="points" type="number" min="${d.minConvertPoints}" max="${d.points}" step="1" required placeholder="Min ${num(d.minConvertPoints)} points" ${canConvert ? '' : 'disabled'}>
          <div class="hint" id="preview">${canConvert ? 'Enter points to see your discount' : `You need at least ${num(d.minConvertPoints)} points. Keep scanning!`}</div></div>
        <div style="display:flex;gap:10px">
          <button type="button" class="btn ghost" id="all" ${canConvert ? '' : 'disabled'}>Use all</button>
          <button type="submit" class="btn block" ${canConvert ? '' : 'disabled'}>${icon('ticket')} Create voucher</button>
        </div>
      </form>
    </div></div>
    <div class="c-section"><h2>My vouchers</h2>${d.vouchers.map(voucherCard).join('') || '<div class="list"><div class="empty">No vouchers yet.</div></div>'}</div>`;

    const form = document.getElementById('convert');
    const preview = () => {
      const p = parseInt(form.points.value, 10) || 0;
      if (p) document.getElementById('preview').textContent = `${num(p)} points = ${rupees(Math.floor((p * d.rate.paise) / d.rate.points))} off`;
    };
    form.points.addEventListener('input', preview);
    document.getElementById('all').addEventListener('click', () => { form.points.value = d.points; preview(); });
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const points = Number(form.points.value);
      const ok = await openModal({ title: 'Create voucher?', text: `${num(points)} points will be converted into a ${rupees(Math.floor((points * d.rate.paise) / d.rate.points))} discount voucher. This cannot be undone by you.`, confirm: 'Create voucher' });
      if (!ok) return;
      busy(form.querySelector('[type=submit]'), async () => {
        try { const r = await API.post('/api/customer/vouchers', { points }); toast(r.message); await load(); }
        catch (err) { toast(err.message, 'bad'); }
      });
    });
  }
  load().catch((e) => toast(e.message, 'bad'));
}

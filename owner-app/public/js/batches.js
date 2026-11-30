const content = adminShell('batches', 'QR codes', 'Generate unique one-time QR codes and print them for your boxes');
if (content) {
  content.innerHTML = `
  <div class="card card-pad"><h3 style="margin-bottom:4px">Generate a new batch</h3>
    <p class="muted small" style="margin-top:0">Every code is random and can be redeemed only once. Download the PDF and print it on sticker sheets (20 per A4 page).</p>
    <form id="gen" class="form-row">
      <div class="field"><label>Product</label><select class="input" name="productId" id="product" required></select></div>
      <div class="field"><label>How many boxes?</label><input class="input" name="quantity" type="number" min="1" max="5000" required placeholder="e.g. 500"></div>
      <div class="field"><label>Note (optional)</label><input class="input" name="note" placeholder="e.g. December production"></div>
      <button class="btn" type="submit">${icon('qr')} Generate codes</button>
    </form></div>
  <div class="card" id="list"></div>
  <div class="card hidden" id="codes"></div>`;

  async function load() {
    const [products, batches] = await Promise.all([API.get('/api/admin/products'), API.get('/api/admin/batches')]);
    const active = products.filter((p) => p.is_active);
    document.getElementById('product').innerHTML = active.length
      ? active.map((p) => `<option value="${p.id}">${esc(p.name)} – ${num(p.points)} pts</option>`).join('')
      : '<option value="">Add a product first</option>';
    document.getElementById('list').innerHTML = `<div class="card-head"><h3>Batches</h3></div>` +
      table(['Batch', 'Product', 'Codes', 'Redeemed', 'Created', ''], batches.map((b) => {
        const pct = Math.round((b.redeemed / b.quantity) * 100);
        return `<tr><td><b>#${b.id}</b>${b.note ? `<div class="muted small">${esc(b.note)}</div>` : ''}</td>
        <td>${esc(b.product_name)}<div class="muted small">${num(b.points_each)} pts each</div></td>
        <td>${num(b.quantity)}${b.voided ? `<div class="small" style="color:var(--bad)">${num(b.voided)} cancelled</div>` : ''}</td>
        <td style="min-width:120px"><div class="progress"><div style="width:${pct}%"></div></div><div class="small muted">${num(b.redeemed)} (${pct}%)</div></td>
        <td class="small">${esc(when(b.created_at))}</td>
        <td style="text-align:right;white-space:nowrap">
          <button class="btn sm" data-pdf="${b.id}">${icon('download')} PDF</button>
          <button class="btn ghost sm" data-codes="${b.id}">View codes</button>
          <button class="btn ghost sm" data-void="${b.id}" title="Cancel unused codes">${icon('ban')}</button></td></tr>`;
      }).join(''), 'No batches yet');
  }

  const form = document.getElementById('gen');
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const body = { productId: Number(form.productId.value), quantity: Number(form.quantity.value), note: form.note.value };
    busy(form.querySelector('button'), async () => {
      try { toast((await API.post('/api/admin/batches', body)).message); form.quantity.value = ''; form.note.value = ''; load(); }
      catch (err) { toast(err.message, 'bad'); }
    });
  });

  document.getElementById('list').addEventListener('click', async (e) => {
    const b = e.target.closest('button'); if (!b) return;
    const { pdf, codes, void: vid } = b.dataset;
    try {
      if (pdf) {
        await busy(b, async () => {
          const res = await fetch(`/api/admin/batches/${pdf}/pdf`, { headers: { Authorization: 'Bearer ' + API.token() } });
          if (!res.ok) throw new Error('Could not create PDF');
          const url = URL.createObjectURL(await res.blob());
          const a = document.createElement('a'); a.href = url; a.download = `qr-batch-${pdf}.pdf`; a.click(); URL.revokeObjectURL(url);
        });
      } else if (codes) {
        const rows = await API.get(`/api/admin/batches/${codes}/codes`);
        const box = document.getElementById('codes'); box.classList.remove('hidden');
        box.innerHTML = `<div class="card-head"><h3>Codes in batch #${codes}</h3></div>` +
          table(['Code', 'Status', 'Points', 'Redeemed by', 'When'], rows.map((c) => `<tr><td class="mono">${esc(c.code)}</td>
            <td>${badge(c.status)}</td><td>${num(c.points)}</td><td>${esc(c.redeemed_by || '–')}</td><td class="small">${esc(when(c.redeemed_at))}</td></tr>`).join(''));
        box.scrollIntoView({ behavior: 'smooth' });
      } else if (vid) {
        const ok = await openModal({ title: `Cancel unused codes in batch #${vid}?`, danger: true, confirm: 'Cancel codes',
          text: 'Use this if stickers were lost or stolen. Customers will no longer be able to redeem the unused codes. This cannot be undone.' });
        if (!ok) return;
        toast((await API.post(`/api/admin/batches/${vid}/void`)).message); load();
      }
    } catch (err) { toast(err.message, 'bad'); }
  });
  load().catch((e) => toast(e.message, 'bad'));
}

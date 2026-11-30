const content = adminShell('products', 'Products', 'Products that carry reward QR codes');
if (content) {
  content.innerHTML = `
  <div class="card card-pad"><h3 style="margin-bottom:14px">Add a product</h3>
    <form id="add" class="form-row">
      <div class="field"><label>Product name</label><input class="input" name="name" required placeholder="e.g. Teddy Bear – Large"></div>
      <div class="field"><label>SKU / model no.</label><input class="input" name="sku" required placeholder="TB-L-01"></div>
      <div class="field"><label>Points per box</label><input class="input" name="points" type="number" min="1" placeholder="Default"></div>
      <button class="btn" type="submit">${icon('plus')} Add product</button>
    </form></div>
  <div class="card" id="list"></div>`;

  async function load() {
    const rows = await API.get('/api/admin/products');
    document.getElementById('list').innerHTML = `<div class="card-head"><h3>All products (${rows.length})</h3></div>` +
      table(['Product', 'SKU', 'Points / box', 'Status', 'QR codes', ''], rows.map((p) => `<tr>
        <td><b>${esc(p.name)}</b></td><td class="mono">${esc(p.sku)}</td><td>${num(p.points)}</td>
        <td>${p.is_active ? badge('ACTIVE') : '<span class="badge VOID">Inactive</span>'}</td>
        <td>${num(p.codes_redeemed)} / ${num(p.codes_total)} redeemed</td>
        <td style="text-align:right"><button class="btn ghost sm" data-edit="${p.id}" data-points="${p.points}" data-active="${p.is_active}" data-name="${esc(p.name)}">Edit</button></td></tr>`).join(''), 'No products yet – add your first one above');
  }

  const form = document.getElementById('add');
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    busy(form.querySelector('button'), async () => {
      try { toast((await API.post('/api/admin/products', Object.fromEntries(new FormData(form)))).message); form.reset(); load(); }
      catch (err) { toast(err.message, 'bad'); }
    });
  });

  document.getElementById('list').addEventListener('click', async (e) => {
    const b = e.target.closest('[data-edit]'); if (!b) return;
    const v = await openModal({ title: 'Edit ' + b.dataset.name, text: 'New points apply to new QR batches only. Printed codes keep their value.',
      fields: [{ name: 'points', label: 'Points per box', type: 'number', value: b.dataset.points },
        { name: 'active', label: 'Active? (yes / no)', value: b.dataset.active === '1' ? 'yes' : 'no' }], confirm: 'Save' });
    if (!v) return;
    try {
      toast((await API.put('/api/admin/products/' + b.dataset.edit, { points: Number(v.points), isActive: /^y/i.test(v.active) })).message);
      load();
    } catch (err) { toast(err.message, 'bad'); }
  });
  load().catch((e) => toast(e.message, 'bad'));
}

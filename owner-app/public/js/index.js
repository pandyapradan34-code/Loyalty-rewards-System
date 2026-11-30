const content = adminShell('dashboard', 'Dashboard', 'Overview of your rewards programme',
  `<a class="btn" href="/batches">${icon('plus')} New QR batch</a>`);
if (content) {
  API.get('/api/admin/stats').then((s) => {
    const stat = (ic, cls, n, l) => `<div class="card stat"><div class="ic ${cls}">${icon(ic)}</div><div><div class="n">${n}</div><div class="l">${l}</div></div></div>`;
    const rate = s.codes.total ? Math.round((s.codes.redeemed / s.codes.total) * 100) : 0;
    const max = Math.max(1, ...s.daily.map((d) => d.scans));
    const last14 = [...Array(14)].map((_, i) => {
      const d = new Date(); d.setDate(d.getDate() - 13 + i);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      const hit = s.daily.find((x) => x.day === key);
      return { label: d.getDate(), n: hit ? hit.scans : 0 };
    });
    content.innerHTML = `
    <div class="stats">
      ${stat('qr', 'c1', num(s.codes.total), 'QR codes printed')}
      ${stat('check', 'c2', num(s.codes.redeemed), `Redeemed (${rate}%)`)}
      ${stat('users', 'c1', num(s.customers), 'Customers')}
      ${stat('coins', 'c3', num(s.pointsIssued), 'Points issued')}
      ${stat('ticket', 'c3', `${num(s.openVouchers)} · ${esc(s.openVouchersText)}`, 'Active vouchers')}
      ${stat('gift', 'c2', esc(s.discountGivenText), `Discount given (${num(s.usedVouchers)} used)`)}
      ${stat('history', 'c1', num(s.outstandingPoints), 'Points in customer wallets')}
      ${stat('alert', 'c4', num(s.failedScans24h), 'Failed scans (24h)')}
    </div>
    <div class="grid-2">
      <div class="card"><div class="card-head"><h3>Scans – last 14 days</h3></div>
        <div class="bars">${last14.map((d) => `<div class="bar"><em>${d.n || ''}</em><div style="height:${(d.n / max) * 100}%"></div><span>${d.label}</span></div>`).join('')}</div></div>
      <div class="card"><div class="card-head"><h3>Products</h3><a href="/products" class="small">Manage</a></div>
        ${table(['Product', 'Redeemed'], s.byProduct.map((p) => {
          const pct = p.total ? Math.round(((p.redeemed || 0) / p.total) * 100) : 0;
          return `<tr><td><b>${esc(p.name)}</b><div class="muted small">${num(p.redeemed || 0)} of ${num(p.total)} codes</div></td>
            <td><div class="progress"><div style="width:${pct}%"></div></div><div class="small muted">${pct}%</div></td></tr>`;
        }).join(''), 'No products yet')}</div>
    </div>
    <div class="card card-pad"><b>Current reward rate:</b> ${num(s.settings.conversion_points)} points = ${rupees(s.settings.conversion_paise)} discount ·
      minimum voucher ${rupees(s.settings.min_convert_paise)} · vouchers valid ${num(s.settings.voucher_valid_days)} days
      <a href="/settings" style="margin-left:8px">Change</a></div>`;
  }).catch((e) => toast(e.message, 'bad'));
}

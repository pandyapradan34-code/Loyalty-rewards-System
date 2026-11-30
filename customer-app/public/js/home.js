if (customerShell('home')) {
  const app = document.getElementById('app');

  function activityRow(h) {
    const earn = h.points > 0;
    const title = h.type === 'EARN' ? (h.product_name || 'Product scanned')
      : h.type === 'CONVERT' ? 'Converted to voucher ' + (h.voucher_code || '')
      : 'Voucher cancelled – points returned';
    return `<div class="list-item"><div class="ic ${earn ? 'earn' : 'spend'}">${icon(h.type === 'EARN' ? 'qr' : h.type === 'CONVERT' ? 'ticket' : 'history')}</div>
      <div class="main"><div class="title">${esc(title)}</div><div class="meta">${esc(when(h.created_at))}</div></div>
      <div class="amt ${earn ? 'plus' : 'minus'}">${earn ? '+' : ''}${num(h.points)}</div></div>`;
  }
  window.activityRow = activityRow;

  API.get('/api/customer/summary').then((d) => {
    const active = d.vouchers.filter((v) => v.status === 'ACTIVE');
    app.innerHTML = `${topBar(d.name, 'Welcome back 👋')}
    <div class="c-section">
      <div class="balance-card">
        <div class="label">Available points</div>
        <div class="pts">${num(d.points)} <small>pts</small></div>
        <div class="worth">Worth ${esc(d.valueText)} off your next purchase</div>
        <div class="rate">${esc(d.rate.text)} · ${num(d.productsScanned)} products scanned</div>
      </div>
    </div>
    <div class="c-section"><div class="quick">
      <a href="/scan"><span class="ic">${icon('scan')}</span>Scan QR</a>
      <a href="/rewards"><span class="ic">${icon('ticket')}</span>Get discount</a>
      <a href="/history"><span class="ic">${icon('history')}</span>History</a>
    </div></div>
    ${active.length ? `<div class="c-section"><h2>Your active vouchers</h2>${active.slice(0, 2).map((v) => `
      <div class="voucher"><div class="left"><div><b>${esc(rupees(v.amount_paise))}</b><span>off</span></div></div>
      <div class="right"><div class="code">${esc(v.code)}</div><div class="muted small">Valid till ${esc(day(v.expires_at))}</div></div></div>`).join('')}</div>` : ''}
    <div class="c-section"><h2>Recent activity</h2>
      <div class="list">${d.history.slice(0, 5).map(activityRow).join('') || `<div class="empty">No points yet.<br>Scan the QR code inside your product box to start earning.</div>`}</div>
    </div>`;
  }).catch((e) => toast(e.message, 'bad'));
}

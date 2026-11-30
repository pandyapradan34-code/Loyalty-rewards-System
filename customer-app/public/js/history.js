if (customerShell('history')) {
  const app = document.getElementById('app');
  API.get('/api/customer/summary').then((d) => {
    const row = (h) => {
      const earn = h.points > 0;
      const title = h.type === 'EARN' ? (h.product_name || 'Product scanned')
        : h.type === 'CONVERT' ? 'Converted to voucher ' + (h.voucher_code || '') : 'Voucher cancelled – points returned';
      return `<div class="list-item"><div class="ic ${earn ? 'earn' : 'spend'}">${icon(h.type === 'EARN' ? 'qr' : h.type === 'CONVERT' ? 'ticket' : 'history')}</div>
        <div class="main"><div class="title">${esc(title)}</div><div class="meta">${esc(when(h.created_at))}</div></div>
        <div class="amt ${earn ? 'plus' : 'minus'}">${earn ? '+' : ''}${num(h.points)}</div></div>`;
    };
    app.innerHTML = `${topBar('Points history', `Total earned: ${num(d.totalEarned)} pts`)}
      <div class="c-section"><div class="list">${d.history.map(row).join('') || '<div class="empty">No activity yet.</div>'}</div></div>`;
  }).catch((e) => toast(e.message, 'bad'));
}

const content = adminShell('activity', 'Scan activity', 'Every scan attempt – successful and failed – for fraud monitoring');
if (content) {
  content.innerHTML = '<div class="card" id="list"></div>';
  API.get('/api/admin/attempts').then((rows) => {
    document.getElementById('list').innerHTML = `<div class="card-head"><h3>Latest 200 attempts</h3></div>` +
      table(['Time', 'Customer', 'Code', 'Result', 'IP address'], rows.map((a) => `<tr>
        <td class="small">${esc(when(a.created_at))}</td><td>${esc(a.email || '–')}</td>
        <td class="mono">${esc(a.code)}</td><td>${badge(a.result)}</td><td class="small muted">${esc(a.ip || '')}</td></tr>`).join(''), 'No scans yet');
  }).catch((e) => toast(e.message, 'bad'));
}

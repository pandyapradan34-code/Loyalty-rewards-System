// Sends a scanned / typed code to the server and returns HTML for the result card
async function claimCode(code) {
  try {
    const r = await API.post('/api/customer/redeem', { code });
    return `<div class="card result ok"><div class="big-ic">${icon('check')}</div>
      <h2>+${num(r.pointsEarned)} points!</h2><p class="muted">${esc(r.message)}</p>
      <p>New balance: <b>${num(r.balance)} points</b></p>
      <div style="display:flex;gap:10px;justify-content:center;margin-top:18px">
        <a class="btn ghost" href="/scan">Scan another</a><a class="btn" href="/rewards">Get discount</a></div></div>`;
  } catch (err) {
    return `<div class="card result bad"><div class="big-ic">${icon('x')}</div>
      <h2>Could not add points</h2><p class="muted">${esc(err.message)}</p>
      <div style="display:flex;gap:10px;justify-content:center;margin-top:18px">
        <a class="btn ghost" href="/home">Go home</a><a class="btn" href="/scan">Try again</a></div></div>`;
  }
}

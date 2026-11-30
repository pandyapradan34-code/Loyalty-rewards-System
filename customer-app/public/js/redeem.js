// Opened when a customer scans the box QR with their normal phone camera.
// QR content: <APP_URL>/redeem?code=XXXXXXXXXXXXXXXX
(async () => {
  const code = new URLSearchParams(location.search).get('code');
  if (!API.token()) {                       // not signed in -> remember code, sign in, come back
    if (code) sessionStorage.setItem('pendingCode', code);
    location.replace('/login');
    return;
  }
  customerShell('scan');
  sessionStorage.removeItem('pendingCode');
  const app = document.getElementById('app');
  app.innerHTML = topBar('Claim points', 'Product QR') + '<div class="c-section" id="area"><div class="card result"><p class="muted">Checking your code…</p></div></div>';
  document.getElementById('area').innerHTML = code ? await claimCode(code)
    : '<div class="card result bad"><h2>No code found</h2><p class="muted">Open the link from the QR code again.</p></div>';
})();

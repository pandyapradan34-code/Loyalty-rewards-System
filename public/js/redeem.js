// Opened when a customer scans the QR on the box with their phone camera.
// The QR contains: <APP_URL>/redeem.html?code=XXXXXXXXXXXXXXXX
(async () => {
  const result = document.getElementById('result');
  const code = new URLSearchParams(location.search).get('code');
  if (!code) { result.textContent = 'No code found in the link.'; return; }

  // Not logged in -> remember the code, send to login, come back after
  if (!API.token()) {
    sessionStorage.setItem('pendingCode', code);
    location.href = '/';
    return;
  }
  if (API.user()?.role === 'admin') { result.textContent = 'Admins cannot redeem codes. Log in as a customer.'; return; }

  try {
    const data = await API.post('/api/customer/redeem', { code });
    sessionStorage.removeItem('pendingCode');
    result.innerHTML = '✅ ' + esc(data.message) + '<div class="muted">New balance: ' + esc(data.balance) + ' points</div>';
  } catch (err) {
    sessionStorage.removeItem('pendingCode');
    result.innerHTML = '❌ ' + esc(err.message);
  }
})();

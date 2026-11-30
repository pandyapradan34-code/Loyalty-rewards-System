const loginForm = document.getElementById('login-form');
const registerForm = document.getElementById('register-form');
const msg = document.getElementById('msg');

// If a code was scanned before logging in, we come back to redeem it after login
const pendingCode = sessionStorage.getItem('pendingCode');
if (pendingCode) document.getElementById('pending-note').classList.remove('hidden');

function afterLogin(user) {
  if (user.role === 'admin') return (location.href = '/admin.html');
  if (pendingCode) return (location.href = '/redeem.html?code=' + encodeURIComponent(pendingCode));
  location.href = '/dashboard.html';
}

// Already logged in? go straight in
if (API.token() && API.user()) afterLogin(API.user());

document.getElementById('tab-login').addEventListener('click', () => switchTab(true));
document.getElementById('tab-register').addEventListener('click', () => switchTab(false));
function switchTab(login) {
  loginForm.classList.toggle('hidden', !login);
  registerForm.classList.toggle('hidden', login);
  document.getElementById('tab-login').classList.toggle('active', login);
  document.getElementById('tab-register').classList.toggle('active', !login);
  msg.textContent = '';
}

loginForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const f = new FormData(loginForm);
  try {
    const data = await API.post('/api/auth/login', { email: f.get('email'), password: f.get('password') });
    API.saveLogin(data);
    afterLogin(data.user);
  } catch (err) { showMsg(msg, err.message, false); }
});

registerForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const f = new FormData(registerForm);
  try {
    const data = await API.post('/api/auth/register', { name: f.get('name'), email: f.get('email'), password: f.get('password') });
    API.saveLogin(data);
    afterLogin(data.user);
  } catch (err) { showMsg(msg, err.message, false); }
});

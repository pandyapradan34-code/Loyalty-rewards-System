// Used by /login and /signup
const API = createApi('customer');
document.getElementById('logo').innerHTML = icon('gift');
const isSignup = location.pathname.startsWith('/signup');
const pending = sessionStorage.getItem('pendingCode');

function next() {
  location.href = pending ? '/redeem?code=' + encodeURIComponent(pending) : '/home';
}
if (API.token()) next();

if (pending) {
  const n = document.getElementById('pending');
  n.innerHTML = icon('gift') + '<span>Sign in or create an account to claim the points from the product you just scanned.</span>';
  n.classList.remove('hidden');
}

const form = document.getElementById('form');
form.addEventListener('submit', (e) => {
  e.preventDefault();
  const body = Object.fromEntries(new FormData(form));
  busy(form.querySelector('button'), async () => {
    try {
      const data = await API.post(isSignup ? '/api/auth/customer/register' : '/api/auth/customer/login', body);
      API.save(data);
      next();
    } catch (err) { toast(err.message, 'bad'); }
  });
});

const API = createApi('admin');
document.getElementById('logo').innerHTML = icon('gift');
if (API.token()) location.replace('/');
const form = document.getElementById('form');
form.addEventListener('submit', (e) => {
  e.preventDefault();
  busy(form.querySelector('button'), async () => {
    try { API.save(await API.post('/api/auth/admin/login', Object.fromEntries(new FormData(form)))); location.href = '/'; }
    catch (err) { toast(err.message, 'bad'); }
  });
});

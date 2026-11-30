if (customerShell('profile')) {
  const app = document.getElementById('app');
  Promise.all([API.get('/api/customer/profile'), API.get('/api/customer/summary')]).then(([p, s]) => {
    app.innerHTML = `${topBar('My profile', 'Account')}
    <div class="c-section"><div class="card card-pad" style="text-align:center">
      <div class="avatar" style="width:72px;height:72px;font-size:24px;margin:0 auto 10px">${esc(initials(p.name))}</div>
      <h2 style="font-size:18px">${esc(p.name)}</h2><div class="muted">${esc(p.email)}</div>
      <div class="muted small">Member since ${esc(day(p.created_at))}</div>
      <div class="quick" style="margin-top:18px">
        <div class="card card-pad" style="padding:12px"><b style="font-size:18px">${num(s.points)}</b><div class="muted small">Points</div></div>
        <div class="card card-pad" style="padding:12px"><b style="font-size:18px">${num(s.productsScanned)}</b><div class="muted small">Scanned</div></div>
        <div class="card card-pad" style="padding:12px"><b style="font-size:18px">${num(s.vouchers.length)}</b><div class="muted small">Vouchers</div></div>
      </div>
    </div></div>
    <div class="c-section"><div class="card card-pad">
      <h3 style="margin-bottom:14px">Personal details</h3>
      <form id="pf">
        <div class="field"><label>Full name</label><input class="input" name="name" value="${esc(p.name)}" required></div>
        <div class="field"><label>Email</label><input class="input" value="${esc(p.email)}" disabled></div>
        <div class="field"><label>Mobile number</label><input class="input" name="phone" type="tel" value="${esc(p.phone || '')}" placeholder="98765 43210"></div>
        <button class="btn block" type="submit">Save changes</button>
      </form>
    </div></div>
    <div class="c-section"><button class="btn ghost block" id="logout">${icon('logout')} Sign out</button></div>`;

    const form = document.getElementById('pf');
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      busy(form.querySelector('button'), async () => {
        try {
          const r = await API.put('/api/customer/profile', Object.fromEntries(new FormData(form)));
          const u = API.user(); u.name = form.name.value; localStorage.setItem('rc_customer_user', JSON.stringify(u));
          toast(r.message);
        } catch (err) { toast(err.message, 'bad'); }
      });
    });
    document.getElementById('logout').addEventListener('click', API.logout);
  }).catch((e) => toast(e.message, 'bad'));
}

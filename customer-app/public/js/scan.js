if (customerShell('scan')) {
  const app = document.getElementById('app');
  app.innerHTML = `${topBar('Scan product', 'Find the QR code inside the box')}
  <div class="c-section" id="area">
    <div class="card scan-frame">
      <div id="reader"></div>
      <div style="display:flex;gap:10px;margin-top:14px">
        <button class="btn block" id="start">${icon('camera')} Open camera</button>
        <label class="btn ghost" style="flex:none">${icon('image')} Photo<input type="file" accept="image/*" id="file" hidden></label>
      </div>
      <p class="hint" id="cam-hint">Point your camera at the QR code. Camera needs permission.</p>
    </div>
    <div class="or">or enter the code manually</div>
    <div class="card card-pad">
      <form id="manual">
        <div class="field"><label>16-character code printed under the QR</label>
          <input class="input mono" name="code" required placeholder="ABCD EFGH JKMN PQRS" autocomplete="off" style="text-transform:uppercase"></div>
        <button class="btn block" type="submit">Add points</button>
      </form>
    </div>
  </div>`;

  const area = document.getElementById('area');
  let scanner = null, done = false;

  async function finish(code) {
    if (done) return; done = true;
    if (scanner && scanner.isScanning) await scanner.stop().catch(() => {});
    area.innerHTML = '<div class="card result"><p class="muted">Checking code…</p></div>';
    area.innerHTML = await claimCode(code);
  }

  document.getElementById('start').addEventListener('click', async (e) => {
    try {
      scanner = scanner || new Html5Qrcode('reader');
      e.currentTarget.disabled = true;
      await scanner.start({ facingMode: 'environment' }, { fps: 10, qrbox: { width: 230, height: 230 } }, (text) => finish(text));
      document.getElementById('cam-hint').textContent = 'Scanning… hold steady.';
    } catch (err) {
      document.getElementById('start').disabled = false;
      document.getElementById('cam-hint').textContent =
        'Camera not available here (it needs https or localhost). Use your phone camera app, upload a photo, or type the code.';
    }
  });

  document.getElementById('file').addEventListener('change', async (e) => {
    const f = e.target.files[0]; if (!f) return;
    try {
      scanner = scanner || new Html5Qrcode('reader');
      finish(await scanner.scanFile(f, false));
    } catch { toast('No QR code found in that photo. Try a clearer picture.', 'bad'); }
  });

  document.getElementById('manual').addEventListener('submit', (e) => { e.preventDefault(); finish(e.target.code.value); });
}

// AP Police Portal — client
(function (global) {
  const SESSION_KEY = 'pp_station_v2';
  const STATION_NAME = 'Old Guntur A.P';
  let allRecords = [];
  let searchTerm = '';

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, c =>
      ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[c]));
  }

  async function api(path, opts) {
    const res = await fetch(path, Object.assign({ headers: { 'Content-Type': 'application/json' } }, opts || {}));
    if (!res.ok) {
      let msg = 'Request failed';
      try { msg = (await res.json()).error || msg; } catch (_) {}
      throw new Error(msg);
    }
    return res.json();
  }

  function fileToDataURL(file) {
    return new Promise((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => resolve(r.result);
      r.onerror = reject;
      r.readAsDataURL(file);
    });
  }

  function setField(id, value) {
    const el = document.getElementById(id);
    if (el) el.value = value || '';
  }

  function getPayload(uploadedPhoto) {
    return {
      name: document.getElementById('name').value.trim(),
      phone: document.getElementById('phone').value.trim(),
      age: document.getElementById('age').value.trim(),
      gender: document.getElementById('gender').value,
      address: document.getElementById('address').value.trim(),
      area: document.getElementById('area').value.trim(),
      details: document.getElementById('details').value.trim(),
      mapsLink: document.getElementById('mapsLink').value.trim(),
      photo: uploadedPhoto,
    };
  }

  function initLogin() {
    const form = document.getElementById('loginForm');
    const codeInput = document.getElementById('stationCode');
    const err = document.getElementById('err');
    if (codeInput && !codeInput.value) codeInput.value = STATION_NAME;
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      err.textContent = '';
      const code = codeInput.value.trim() || STATION_NAME;
      try {
        const r = await api('/api/login', { method: 'POST', body: JSON.stringify({ code }) });
        localStorage.setItem(SESSION_KEY, r.station);
        location.href = '/dashboard';
      } catch (e2) { err.textContent = e2.message; }
    });
  }

  function downloadBlob(filename, mime, data) {
    const blob = new Blob([data], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = filename;
    document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(url); a.remove(); }, 100);
  }

  function showDeleteDialog(name) {
    return new Promise((resolve) => {
      const old = document.querySelector('.delete-modal');
      if (old) old.remove();
      const wrap = document.createElement('div');
      wrap.className = 'delete-modal';
      wrap.innerHTML = `
        <div class="delete-box" role="dialog" aria-modal="true" aria-label="Delete person">
          <span class="shine"></span>
          <div class="chakra-small"></div>
          <h3>Delete person?</h3>
          <p>This will remove <strong>${esc(name)}</strong> from all synced devices.</p>
          <div class="delete-actions">
            <button class="btn ghost" data-choice="no">Cancel</button>
            <button class="btn danger" data-choice="yes">Delete</button>
          </div>
        </div>`;
      document.body.appendChild(wrap);
      wrap.querySelectorAll('[data-choice]').forEach(btn => {
        btn.addEventListener('click', () => {
          const yes = btn.dataset.choice === 'yes';
          wrap.classList.add('closing');
          setTimeout(() => { wrap.remove(); resolve(yes); }, 180);
        });
      });
    });
  }

  function initDashboard() {
    const station = localStorage.getItem(SESSION_KEY) || sessionStorage.getItem(SESSION_KEY);
    if (!station) { location.href = '/'; return; }
    document.getElementById('stationLabel').textContent = 'Station: ' + station;
    document.getElementById('logoutBtn').addEventListener('click', () => {
      localStorage.removeItem(SESSION_KEY);
      sessionStorage.removeItem(SESSION_KEY);
      location.href = '/';
    });

    const list = document.getElementById('list');
    const countLabel = document.getElementById('countLabel');
    const addForm = document.getElementById('addForm');
    const addErr = document.getElementById('addErr');
    const syncBtn = document.getElementById('syncBtn');
    const syncToast = document.getElementById('syncToast');
    const tabAdd = document.getElementById('tabAdd');
    const tabSaved = document.getElementById('tabSaved');
    const addSection = document.getElementById('addSection');
    const savedSection = document.getElementById('savedSection');
    const formTitle = document.getElementById('formTitle');
    const submitBtn = document.getElementById('submitBtn');
    const cancelEditBtn = document.getElementById('cancelEditBtn');
    const photoUpload = document.getElementById('photoUpload');
    const photoPreview = document.getElementById('photoPreview');
    const photoPreviewWrap = document.getElementById('photoPreviewWrap');
    const photoClear = document.getElementById('photoClear');
    const searchInput = document.getElementById('searchInput');
    const searchBtn = document.getElementById('searchBtn');
    const downloadAllBtn = document.getElementById('downloadAllBtn');
    let uploadedPhoto = '';
    let editingId = '';

    function showTab(which) {
      const isAdd = which === 'add';
      tabAdd.classList.toggle('active', isAdd);
      tabSaved.classList.toggle('active', !isAdd);
      addSection.style.display = isAdd ? '' : 'none';
      savedSection.style.display = isAdd ? 'none' : '';
      if (!isAdd) sync(true);
    }
    tabAdd.addEventListener('click', () => { resetForm(); showTab('add'); });
    tabSaved.addEventListener('click', () => showTab('saved'));

    photoUpload.addEventListener('change', async (e) => {
      const f = e.target.files && e.target.files[0];
      if (!f) return;
      uploadedPhoto = await fileToDataURL(f);
      photoPreview.src = uploadedPhoto;
      photoPreviewWrap.style.display = '';
    });
    photoClear.addEventListener('click', () => {
      uploadedPhoto = ''; photoUpload.value = ''; photoPreviewWrap.style.display = 'none';
    });

    function resetForm() {
      editingId = '';
      addForm.reset();
      uploadedPhoto = '';
      photoUpload.value = '';
      photoPreviewWrap.style.display = 'none';
      formTitle.textContent = 'Add Person';
      submitBtn.textContent = 'Add Person';
      cancelEditBtn.style.display = 'none';
      addErr.textContent = '';
    }

    function startEdit(id) {
      const item = allRecords.find(x => x.id === id);
      if (!item) return;
      editingId = id;
      setField('name', item.name);
      setField('phone', item.phone);
      setField('age', item.age);
      setField('gender', item.gender);
      setField('address', item.address);
      setField('area', item.area);
      setField('details', item.details);
      setField('mapsLink', item.mapsLink);
      uploadedPhoto = item.photo || '';
      if (uploadedPhoto) {
        photoPreview.src = uploadedPhoto;
        photoPreviewWrap.style.display = '';
      } else {
        photoPreviewWrap.style.display = 'none';
      }
      formTitle.textContent = 'Edit Person';
      submitBtn.textContent = 'Save Changes';
      cancelEditBtn.style.display = '';
      showTab('add');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
    cancelEditBtn.addEventListener('click', resetForm);

    function filterItems() {
      const q = searchTerm.trim().toLowerCase();
      if (!q) return allRecords;
      return allRecords.filter(it =>
        [it.name, it.phone, it.area, it.address, it.details, it.gender]
          .some(v => String(v || '').toLowerCase().includes(q))
      );
    }

    function renderList() {
      const items = filterItems();
      countLabel.textContent = items.length + ' / ' + allRecords.length + ' person' + (allRecords.length === 1 ? '' : 's');
      if (!items.length) {
        list.innerHTML = '<p class="muted small">' + (allRecords.length ? 'No matches for your search.' : 'No persons yet. Add one from the "Add Person" tab.') + '</p>';
        return;
      }
      list.innerHTML = '';
      const origin = location.origin;
      items.forEach((it, idx) => {
        const serial = allRecords.findIndex(x => x.id === it.id) + 1 || idx + 1;
        const scanUrl = origin + '/view/' + it.id;
        const card = document.createElement('div');
        card.className = 'person';
        const photoEl = it.photo
          ? `<img src="${esc(it.photo)}" alt="${esc(it.name)}"/>`
          : `<span class="photo-empty">No photo</span>`;
        card.innerHTML = `
          <div class="person-number" aria-label="Person number">${serial}</div>
          <div class="photo-frame">${photoEl}</div>
          <div class="person-head"><h3>${esc(it.name)}</h3></div>
          <div class="small"><strong>Mobile:</strong> ${esc(it.phone) || '-'}</div>
          <div class="small"><strong>Age / Gender:</strong> ${esc(it.age) || '-'} / ${esc(it.gender) || '-'}</div>
          <div class="small"><strong>Area:</strong> ${esc(it.area) || '-'}</div>
          <div class="qr-wrap">
            <a href="${esc(scanUrl)}" target="_blank" rel="noopener" title="Open profile">
              <canvas class="qrcanvas"></canvas>
            </a>
          </div>
          <div class="small muted" style="text-align:center">Scan with any camera → opens View page</div>
          <div class="actions">
            <button class="btn primary" data-edit="${esc(it.id)}">Edit</button>
            <a class="btn ghost" target="_blank" rel="noopener" href="${origin}/p/${esc(it.id)}">Open</a>
            ${it.mapsLink ? `<a class="btn ghost" target="_blank" rel="noopener" href="${esc(it.mapsLink)}">Maps</a>` : ''}
            <button class="btn danger" data-del="${esc(it.id)}">Delete</button>
          </div>`;
        list.appendChild(card);
        const canvas = card.querySelector('.qrcanvas');
        if (global.QRCode) {
          QRCode.toCanvas(canvas, scanUrl, { width: 220, margin: 1, errorCorrectionLevel: 'H', color: { dark: '#0a3d0a', light: '#ffffff' } });
        }
      });
      list.querySelectorAll('button[data-edit]').forEach(b => {
        b.addEventListener('click', () => startEdit(b.dataset.edit));
      });
      list.querySelectorAll('button[data-del]').forEach(b => {
        b.addEventListener('click', async () => {
          const item = allRecords.find(x => x.id === b.dataset.del);
          const ok = await showDeleteDialog(item ? item.name : 'this person');
          if (!ok) return;
          try { await api('/api/persons/' + b.dataset.del, { method: 'DELETE' }); await sync(true); }
          catch (e) { alert(e.message); }
        });
      });
    }

    async function sync(silent) {
      syncBtn.classList.add('syncing');
      try {
        allRecords = await api('/api/persons');
        renderList();
        if (!silent) {
          syncToast.classList.add('show');
          setTimeout(() => syncToast.classList.remove('show'), 1400);
        }
      } catch (e) { addErr.textContent = 'Sync failed: ' + e.message; }
      finally { syncBtn.classList.remove('syncing'); }
    }

    syncBtn.addEventListener('click', () => sync(false));

    function doSearch() { searchTerm = searchInput.value; renderList(); }
    searchBtn.addEventListener('click', doSearch);
    searchInput.addEventListener('input', doSearch);
    searchInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); doSearch(); } });

    downloadAllBtn.addEventListener('click', () => {
      if (!allRecords.length) { alert('No persons to download.'); return; }
      const stripped = allRecords.map(({ photo, ...rest }) => rest);
      downloadBlob('ap-police-persons-' + new Date().toISOString().slice(0,10) + '.json',
        'application/json', JSON.stringify(stripped, null, 2));
    });

    addForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      addErr.textContent = '';
      const payload = getPayload(uploadedPhoto);
      if (!payload.name) { addErr.textContent = 'Name is required'; return; }
      try {
        if (editingId) {
          await api('/api/persons/' + editingId, { method: 'PUT', body: JSON.stringify(payload) });
        } else {
          await api('/api/persons', { method: 'POST', body: JSON.stringify(payload) });
        }
        resetForm();
        await sync(true);
        showTab('saved');
      } catch (err) { addErr.textContent = err.message; }
    });

    sync(true);
    setInterval(() => { if (savedSection.style.display !== 'none') sync(true); }, 10000);
  }

  global.PolicePortal = { initLogin, initDashboard };
})(window);

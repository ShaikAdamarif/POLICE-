// AP Police Portal — Express + Neon Postgres (permanent cloud storage)
const express = require('express');
const path = require('path');
const { Pool } = require('pg');

const PORT = process.env.PORT || 3000;
const STATION_CODE = 'old guntur a.p';

const DATABASE_URL =
  process.env.DATABASE_URL ||
  'postgresql://neondb_owner:npg_2oFAvPSt5QYj@ep-patient-cloud-apktl1bc-pooler.c-7.us-east-1.aws.neon.tech/neondb?sslmode=require&channel_binding=require';

const pool = new Pool({
  connectionString: DATABASE_URL,
  ssl: { rejectUnauthorized: false },
  max: 3,
});

// Ensure table exists (runs once per cold start)
let initPromise = null;
function ensureSchema() {
  if (!initPromise) {
    initPromise = pool.query(`
      CREATE TABLE IF NOT EXISTS persons (
        id text PRIMARY KEY,
        name text NOT NULL,
        phone text,
        age text,
        gender text,
        address text,
        area text,
        details text,
        maps_link text,
        photo text,
        created_at bigint NOT NULL
      );
    `).catch(err => { initPromise = null; throw err; });
  }
  return initPromise;
}

const app = express();
app.use(express.json({ limit: '12mb' }));
app.use(express.static(path.join(__dirname, 'public')));
app.use(express.static(__dirname));

app.post('/api/login', (req, res) => {
  const code = String((req.body && req.body.code) || '').trim().toLowerCase();
  if (code !== STATION_CODE) return res.status(401).json({ error: 'Invalid station code' });
  res.json({ ok: true, station: 'Old Guntur A.P' });
});

app.get('/api/persons', async (_req, res) => {
  try {
    await ensureSchema();
    const { rows } = await pool.query('SELECT * FROM persons ORDER BY created_at DESC');
    res.json(rows.map(mapRow));
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.post('/api/persons', async (req, res) => {
  try {
    await ensureSchema();
    const b = req.body || {};
    if (!b.name) return res.status(400).json({ error: 'Name required' });
    const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
    await pool.query(
      `INSERT INTO persons (id,name,phone,age,gender,address,area,details,maps_link,photo,created_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
      [id, b.name, b.phone || '', b.age || '', b.gender || '', b.address || '',
       b.area || '', b.details || '', b.mapsLink || '', b.photo || '', Date.now()]
    );
    res.json({ id });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.put('/api/persons/:id', async (req, res) => {
  try {
    await ensureSchema();
    const b = req.body || {};
    if (!b.name) return res.status(400).json({ error: 'Name required' });
    const { rowCount } = await pool.query(
      `UPDATE persons SET name=$1,phone=$2,age=$3,gender=$4,address=$5,area=$6,
       details=$7,maps_link=$8,photo=$9 WHERE id=$10`,
      [b.name, b.phone || '', b.age || '', b.gender || '', b.address || '',
       b.area || '', b.details || '', b.mapsLink || '', b.photo || '', req.params.id]
    );
    if (!rowCount) return res.status(404).json({ error: 'Record not found' });
    res.json({ ok: true });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.delete('/api/persons/:id', async (req, res) => {
  try {
    await ensureSchema();
    await pool.query('DELETE FROM persons WHERE id=$1', [req.params.id]);
    res.json({ ok: true });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

function mapRow(r) {
  return {
    id: r.id, name: r.name, phone: r.phone, age: r.age, gender: r.gender,
    address: r.address, area: r.area, details: r.details,
    mapsLink: r.maps_link, photo: r.photo || '', createdAt: Number(r.created_at)
  };
}

app.get('/p/:id', async (req, res) => {
  try {
    await ensureSchema();
    const { rows } = await pool.query('SELECT * FROM persons WHERE id=$1', [req.params.id]);
    if (!rows.length) return res.status(404).send(notFound());
    res.set('Content-Type', 'text/html; charset=utf-8');
    res.send(renderProfile(mapRow(rows[0])));
  } catch (e) {
    res.status(500).send('<pre>' + esc(e.message) + '</pre>');
  }
});

app.get('/view/:id', async (req, res) => {
  try {
    await ensureSchema();
    const { rows } = await pool.query('SELECT id,name,photo FROM persons WHERE id=$1', [req.params.id]);
    if (!rows.length) return res.status(404).send(notFound());
    const r = rows[0];
    res.set('Content-Type', 'text/html; charset=utf-8');
    res.send(`<!doctype html><html><head><meta charset="utf-8"/>
<meta name="viewport" content="width=device-width,initial-scale=1"/>
<title>AP Police — ${esc(r.name)}</title><link rel="stylesheet" href="/style.css"/></head>
<body class="profile-body tricolor-bg"><div class="flag-bg" aria-hidden="true"><span class="shine"></span></div>
<header class="topbar"><img src="/logo.png" class="logo-sm" alt=""/><h1>AP Police Portal</h1></header>
<main class="profile-main"><div class="profile-card" style="text-align:center">
${r.photo ? `<img src="${esc(r.photo)}" class="profile-photo" alt=""/>` : `<img src="/logo.png" class="profile-logo" alt=""/>`}
<h2 class="profile-name">${esc(r.name)}</h2>
<p class="muted">Tap below to view full profile and location.</p>
<a class="btn primary block view-btn" href="/p/${esc(r.id)}">View</a>
</div></main></body></html>`);
  } catch (e) {
    res.status(500).send('<pre>' + esc(e.message) + '</pre>');
  }
});

app.get('/', (_, res) => res.sendFile(path.join(__dirname, 'index.html')));
app.get('/dashboard', (_, res) => res.sendFile(path.join(__dirname, 'dashboard.html')));

function notFound() {
  return '<h1 style="font-family:sans-serif;text-align:center;margin-top:40px">Record not found</h1>';
}
function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, c =>
    ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[c]));
}
function renderProfile(p) {
  const maps = p.mapsLink || '';
  const mapsEmbed = maps
    ? `<iframe class="map-frame" src="https://maps.google.com/maps?q=${encodeURIComponent(maps.replace(/^.*[?&]q=/,'').split('&')[0] || maps)}&output=embed" loading="lazy" referrerpolicy="no-referrer-when-downgrade"></iframe>`
    : '';
  return `<!doctype html><html lang="en"><head>
<meta charset="utf-8" /><meta name="viewport" content="width=device-width,initial-scale=1" />
<title>${esc(p.name)} — AP Police Profile</title>
<link rel="stylesheet" href="/style.css" />
</head><body class="profile-body tricolor-bg">
<div class="flag-bg" aria-hidden="true"><span class="shine"></span></div>
<header class="topbar"><img src="/logo.png" alt="AP Police" class="logo-sm" /><h1>AP Police — Profile</h1></header>
<main class="profile-main"><div class="profile-card">
${p.photo ? `<img src="${esc(p.photo)}" alt="${esc(p.name)}" class="profile-photo" />` : `<img src="/logo.png" alt="AP Police" class="profile-logo" />`}
<h2 class="profile-name">${esc(p.name)}</h2>
<div class="rows">
<div class="row"><span>Mobile</span><b>${esc(p.phone) || '-'}</b></div>
<div class="row"><span>Age</span><b>${esc(p.age) || '-'}</b></div>
<div class="row"><span>Gender</span><b>${esc(p.gender) || '-'}</b></div>
<div class="row"><span>Address</span><b>${esc(p.address) || '-'}</b></div>
<div class="row"><span>Area</span><b>${esc(p.area) || '-'}</b></div>
<div class="row"><span>Details</span><b>${esc(p.details) || '-'}</b></div>
</div>
${mapsEmbed}
${maps ? `<a class="location-btn" href="${esc(maps)}" target="_blank" rel="noopener"><span class="pin">📍</span> Open in Google Maps</a>` : ''}
</div></main></body></html>`;
}

module.exports = app;
if (require.main === module) {
  app.listen(PORT, () => console.log('AP Police Portal on :' + PORT));
}

// AgriTracePay backend: Express + SQLite + JWT. Ledger = hash-chained checkpoint records (test network, mock mPHP token).
const express = require('express'), { DatabaseSync } = require('node:sqlite'), bcrypt = require('bcryptjs'),
  jwt = require('jsonwebtoken'), crypto = require('crypto'), QR = require('qrcode'), path = require('path');
const SECRET = process.env.JWT_SECRET || 'agritracepay-dev-secret';
if (!process.env.JWT_SECRET) console.warn('Note: using the built-in dev JWT secret. Set JWT_SECRET before any real deployment.');
const db = new DatabaseSync(path.join(__dirname, 'agritracepay.db'));
const sha = s => crypto.createHash('sha256').update(s).digest('hex');
const metrics = [];
const r2 = n => Math.round(n * 100) / 100;
// Cabuyao's 18 barangays (single source of truth for spelling)
const BARANGAYS = ['Baclaran', 'Banay-banay', 'Banlic', 'Barangay I (Poblacion)', 'Barangay II (Poblacion)', 'Barangay III (Poblacion)', 'Bigaa', 'Butong', 'Casile', 'Diezmo', 'Gulod', 'Mamatid', 'Marinig', 'Niugan', 'Pittland', 'Pulo', 'Sala', 'San Isidro'];
const brgyKey = x => String(x || '').toLowerCase().replace(/[^a-z0-9]/g, '');
const brgyOf = x => BARANGAYS.find(b => brgyKey(b) === brgyKey(x));
// Philippine mobile numbers -> canonical +639XXXXXXXXX (accepts 0917 123 4567, 639171234567, +63 917 123 4567)
const normMobile = s => { const d = String(s || '').replace(/\D/g, ''); const m = d.startsWith('63') ? d.slice(2) : d.startsWith('0') ? d.slice(1) : d; return /^9\d{9}$/.test(m) ? '+63' + m : null; };
const one = (sql, ...a) => { const r = db.prepare(sql).get(...a); return r ? Object.values(r)[0] : undefined; };
db.exec(`
CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY, role TEXT, name TEXT, org TEXT, login TEXT UNIQUE, hash TEXT);
CREATE TABLE IF NOT EXISTS producers(id INTEGER PRIMARY KEY, name TEXT, type TEXT, barangay TEXT, mobile TEXT UNIQUE, pin_hash TEXT);
CREATE TABLE IF NOT EXISTS batches(id INTEGER PRIMARY KEY, code TEXT UNIQUE, producer_id INT, buyer_id INT, product TEXT, kg REAL,
  barangay TEXT, harvest TEXT, rate REAL, notes TEXT, status TEXT DEFAULT 'registered', updated TEXT);
CREATE TABLE IF NOT EXISTS checkpoints(id INTEGER PRIMARY KEY, batch_id INT, stage TEXT, location TEXT, notes TEXT, by_name TEXT, at TEXT, prev TEXT, hash TEXT);
CREATE TABLE IF NOT EXISTS escrow(batch_id INT PRIMARY KEY, amount REAL, status TEXT, release_tx TEXT, released_at TEXT);
CREATE TABLE IF NOT EXISTS assist(id INTEGER PRIMARY KEY, batch_id INT, producer_id INT, note TEXT, at TEXT);`);
// Tidy-ups for data entered by earlier versions: canonical mobile format and barangay spelling
for (const p of db.prepare('SELECT id,mobile FROM producers WHERE mobile IS NOT NULL').all()) {
  const m = normMobile(p.mobile); if (m && m !== p.mobile) try { db.prepare('UPDATE producers SET mobile=? WHERE id=?').run(m, p.id); } catch { }
}
for (const t of ['batches', 'producers']) for (const r of db.prepare(`SELECT DISTINCT barangay FROM ${t}`).all()) {
  const c = brgyOf(r.barangay); if (c && c !== r.barangay) db.prepare(`UPDATE ${t} SET barangay=? WHERE barangay=?`).run(c, r.barangay);
}

function addCheckpoint(b, stage, location, notes, by, at = new Date().toISOString()) {
  const t0 = process.hrtime.bigint();
  const prev = one('SELECT hash FROM checkpoints ORDER BY id DESC LIMIT 1') || '0'.repeat(64);
  const hash = sha(prev + b.code + stage + location + at + by);
  db.prepare('INSERT INTO checkpoints(batch_id,stage,location,notes,by_name,at,prev,hash) VALUES(?,?,?,?,?,?,?,?)')
    .run(b.id, stage, location, notes || '', by, at, prev, hash);
  db.prepare('UPDATE batches SET updated=? WHERE id=?').run(at, b.id);
  metrics.push(Number(process.hrtime.bigint() - t0) / 1e6);
  return hash;
}
function createBatch(o) {
  const id = (one('SELECT MAX(id) FROM batches') || 0) + 1, code = 'AT-' + (1000 + id), at = o.at || new Date().toISOString();
  db.prepare('INSERT INTO batches(id,code,producer_id,buyer_id,product,kg,barangay,harvest,rate,notes,updated) VALUES(?,?,?,?,?,?,?,?,?,?,?)')
    .run(id, code, o.producer_id, o.buyer_id, o.product, o.kg, o.barangay, o.harvest, o.rate, o.notes || '', at);
  db.prepare('INSERT INTO escrow(batch_id,amount,status) VALUES(?,?,?)').run(id, r2(o.kg * o.rate), 'awaiting_pickup');
  const b = { id, code };
  addCheckpoint(b, 'Registration', o.barangay + ' landing', 'Batch QR issued by ' + o.by, o.by, at);
  return b;
}
function seed() {
  if (one('SELECT COUNT(*) FROM users')) return;
  const U = (role, name, org, login, pw) => db.prepare('INSERT INTO users(role,name,org,login,hash) VALUES(?,?,?,?,?)').run(role, name, org, login, bcrypt.hashSync(pw, 8)).lastInsertRowid;
  U('officer', 'Mila Cruz', 'Cabuyao Cooperative', 'officer@demo.agritracepay.test', 'officer123');
  U('handler', 'T. Ramos', 'Cabuyao Transport Cooperative', 'HANDLER-DEMO-001', 'handler123');
  const b1 = U('buyer', 'A. Reyes', 'Laguna Public Market', 'buyer@demo.agritracepay.test', 'buyer123');
  const b2 = U('buyer', 'Ka Inato', 'Ka Inato Restaurant - Cabuyao', 'kainato@demo.agritracepay.test', 'buyer123');
  const b3 = U('buyer', 'Luzviminda', 'Luzviminda Snack Store', 'luz@demo.agritracepay.test', 'buyer123');
  const b4 = U('buyer', 'Stall 14', 'Laguna Market Stall #14', 'stall14@demo.agritracepay.test', 'buyer123');
  const P = (n, t, br, m) => db.prepare('INSERT INTO producers(name,type,barangay,mobile,pin_hash) VALUES(?,?,?,?,?)').run(n, t, br, m, bcrypt.hashSync('123456', 8)).lastInsertRowid;
  const p1 = P('Juan de la Cruz', 'Fisherfolk', 'Banay-banay', '+639123456781'), p2 = P('Elena Bautista', 'Farmer', 'San Isidro', '+639123456789'),
    p3 = P('Pedro Mercado', 'Fisherfolk', 'Niugan', '+639123456783'), p4 = P('Ricardo Sarmiento', 'Farmer', 'Gulod', '+639123456784');
  const mk = (p, b, product, kg, br, rate, at) => createBatch({ producer_id: p, buyer_id: b, product, kg, barangay: br, rate, harvest: at.slice(0, 10), by: 'Mila Cruz', at });
  const tx = (b, st, loc, by, at, status, es) => { addCheckpoint(b, st, loc, '', by, at); db.prepare('UPDATE batches SET status=? WHERE id=?').run(status, b.id); if (es) db.prepare('UPDATE escrow SET status=? WHERE batch_id=?').run(es, b.id); };
  let b = mk(p1, b1, 'Fresh Tilapia', 25, 'Banay-banay', 75, '2026-11-24T06:10:00+08:00');
  tx(b, 'Weighing / packing', 'Cooperative station', 'Mila Cruz', '2026-11-24T08:45:00+08:00', 'in_transit', 'held');
  tx(b, 'Transport scan', 'City transport terminal', 'T. Ramos', '2026-11-25T14:32:00+08:00', 'in_transit');
  tx(b, 'Cold storage', 'Cabuyao cold storage', 'T. Ramos', '2026-11-26T19:42:00+08:00', 'in_transit');
  b = mk(p2, b2, 'Kangkong bundles', 18, 'San Isidro', 30, '2026-11-24T07:20:00+08:00');
  tx(b, 'Weighing / packing', 'Cooperative station', 'Mila Cruz', '2026-11-25T06:05:00+08:00', 'in_transit', 'held');
  tx(b, 'Transport scan', 'City transport terminal', 'T. Ramos', '2026-11-25T09:40:00+08:00', 'in_transit');
  b = mk(p3, b3, 'Dried fish (tinapa)', 12, 'Niugan', 35, '2026-11-20T08:00:00+08:00');
  tx(b, 'Transport scan', 'City transport terminal', 'T. Ramos', '2026-11-21T09:00:00+08:00', 'in_transit', 'held');
  const h = addCheckpoint(b, 'Receipt confirmed', 'Luzviminda Snack Store', '', 'Luzviminda', '2026-11-22T10:04:00+08:00');
  db.prepare("UPDATE batches SET status='released' WHERE id=?").run(b.id);
  db.prepare("UPDATE escrow SET status='released',release_tx=?,released_at=? WHERE batch_id=?").run('0x' + h.slice(0, 40), '2026-11-22T10:04:00+08:00', b.id);
  mk(p4, b4, 'Okra', 12, 'Gulod', 30, '2026-11-28T08:05:00+08:00');
}
// Extra demo accounts (idempotent: only runs once, also on databases created by older versions)
function seedExtra() {
  if (one("SELECT COUNT(*) FROM producers WHERE mobile='+639171234501'")) return;
  const addBuyer = (name, org, login) => db.prepare("INSERT OR IGNORE INTO users(role,name,org,login,hash) VALUES('buyer',?,?,?,?)").run(name, org, login, bcrypt.hashSync('buyer123', 8));
  addBuyer('Rosa Villareal', 'Cabuyao Fresh Mart', 'rosa@demo.agritracepay.test');
  addBuyer('Chef Dado', "Dado's Carinderia", 'dado@demo.agritracepay.test');
  addBuyer('Mang Tonyo', "Tonyo's Fish Stand", 'tonyo@demo.agritracepay.test');
  addBuyer('Nena Lim', 'Sala Grocery & Sari-sari Store', 'nena@demo.agritracepay.test');
  const addProd = (name, type, br, m) => db.prepare('INSERT OR IGNORE INTO producers(name,type,barangay,mobile,pin_hash) VALUES(?,?,?,?,?)').run(name, type, br, m, bcrypt.hashSync('123456', 8));
  [['Maria Santos', 'Farmer', 'Marinig', '+639171234501'], ['Roberto Dela Peña', 'Fisherfolk', 'Bigaa', '+639171234502'], ['Lorna Aquino', 'Farmer', 'Casile', '+639171234503'],
    ['Danilo Villanueva', 'Fisherfolk', 'Banlic', '+639171234504'], ['Teresita Manalo', 'Farmer', 'Pulo', '+639171234505'], ['Alfredo Navarro', 'Fisherfolk', 'Baclaran', '+639171234506'],
    ['Corazon Pascual', 'Farmer', 'Sala', '+639171234507'], ['Eduardo Macaraeg', 'Fisherfolk', 'Butong', '+639171234508']].forEach(a => addProd(...a));
  const bid = l => one('SELECT id FROM users WHERE login=?', l), pid = m => one('SELECT id FROM producers WHERE mobile=?', m), ago = h => new Date(Date.now() - h * 36e5).toISOString();
  const mk = (m, buyer, product, kg, br, rate, h) => createBatch({ producer_id: pid(m), buyer_id: bid(buyer), product, kg, barangay: br, rate, harvest: ago(h).slice(0, 10), by: 'Mila Cruz', at: ago(h) });
  const step = (b, st, loc, by, h) => { addCheckpoint(b, st, loc, '', by, ago(h)); db.prepare("UPDATE batches SET status='in_transit' WHERE id=?").run(b.id); db.prepare("UPDATE escrow SET status='held' WHERE batch_id=?").run(b.id); };
  mk('+639171234501', 'rosa@demo.agritracepay.test', 'Eggplant (talong)', 20, 'Marinig', 45, 3);
  let b = mk('+639171234502', 'tonyo@demo.agritracepay.test', 'Fresh Bangus', 30, 'Bigaa', 120, 30);
  step(b, 'Weighing / packing', 'Cooperative station', 'Mila Cruz', 28); step(b, 'Transport scan', 'City transport terminal', 'T. Ramos', 20);
  b = mk('+639171234503', 'dado@demo.agritracepay.test', 'Sitaw (string beans)', 15, 'Casile', 55, 22);
  step(b, 'Transport scan', 'City transport terminal', 'T. Ramos', 12);
  b = mk('+639171234504', 'nena@demo.agritracepay.test', 'Tilapia', 40, 'Banlic', 80, 70);
  step(b, 'Transport scan', 'City transport terminal', 'T. Ramos', 60); step(b, 'Cold storage', 'Cabuyao cold storage', 'T. Ramos', 50);
  const h = addCheckpoint(b, 'Receipt confirmed', 'Sala Grocery & Sari-sari Store', 'Buyer confirmed delivery', 'Nena Lim', ago(40));
  db.prepare("UPDATE batches SET status='released' WHERE id=?").run(b.id);
  db.prepare("UPDATE escrow SET status='released',release_tx=?,released_at=? WHERE batch_id=?").run('0x' + h.slice(0, 40), ago(40), b.id);
  mk('+639171234505', 'rosa@demo.agritracepay.test', 'Kamote (sweet potato)', 25, 'Pulo', 28, 5);
}
seed(); seedExtra();

const app = express();
app.use((req, res, next) => { res.setHeader('X-Content-Type-Options', 'nosniff'); res.setHeader('Referrer-Policy', 'same-origin'); if (req.path.startsWith('/api')) res.setHeader('Cache-Control', 'no-store'); next(); });
app.use(express.json({ limit: '50kb' })); app.use(express.static(path.join(__dirname, 'public')));
const auth = (...roles) => (req, res, next) => {
  try { req.u = jwt.verify((req.headers.authorization || '').slice(7), SECRET); } catch { return res.status(401).json({ error: 'Please sign in again.' }); }
  if (roles.length && !roles.includes(req.u.role)) return res.status(403).json({ error: 'Your role cannot do this.' });
  next();
};
const Q = `SELECT b.*,p.name producer,p.type ptype,u.name buyer,u.org buyer_org,e.amount,e.status estatus,e.release_tx,e.released_at
 FROM batches b JOIN producers p ON p.id=b.producer_id JOIN users u ON u.id=b.buyer_id LEFT JOIN escrow e ON e.batch_id=b.id`;
const scope = u => u.role === 'buyer' ? [' WHERE b.buyer_id=?', [u.id]] : u.role === 'farmer' ? [' WHERE b.producer_id=?', [u.id]] : ['', []];
const bad = (res, m, c = 400) => res.status(c).json({ error: m });

const attempts = new Map(); // simple brute-force guard: 10 failed sign-ins / 15 min per device + account
const recent = k => { const n = Date.now(), a = (attempts.get(k) || []).filter(t => n - t < 9e5); attempts.set(k, a); return a; };
app.post('/api/login', (req, res) => {
  const { role, login, secret } = req.body || {}; let u;
  if (typeof login !== 'string' || typeof secret !== 'string' || !login.trim() || !secret) return bad(res, 'Please fill in all fields.');
  if (!['officer', 'handler', 'buyer', 'farmer'].includes(role)) return bad(res, 'Please choose a role.');
  const key = (req.ip || '') + '|' + role + '|' + login.trim().toLowerCase();
  if (recent(key).length >= 10) return bad(res, 'Too many attempts. Please wait a few minutes and try again.', 429);
  if (role === 'farmer') {
    const m = normMobile(login), p = db.prepare('SELECT * FROM producers WHERE mobile IN (?,?)').get(m || login.trim(), m ? '0' + m.slice(3) : login.trim());
    if (p && p.pin_hash && bcrypt.compareSync(secret, p.pin_hash)) u = { role, id: p.id, name: p.name, org: p.type };
  } else {
    const r = db.prepare('SELECT * FROM users WHERE lower(login)=lower(?) AND role=?').get(login.trim(), role);
    if (r && bcrypt.compareSync(secret, r.hash)) u = { role, id: r.id, name: r.name, org: r.org };
  }
  if (!u) { recent(key).push(Date.now()); return bad(res, 'Incorrect credentials for this role.', 401); }
  attempts.delete(key);
  res.json({ token: jwt.sign(u, SECRET, { expiresIn: '8h' }), user: u });
});
app.get('/api/batches', auth(), (req, res) => { const [w, a] = scope(req.u); res.json(db.prepare(Q + w + ' ORDER BY b.id DESC').all(...a)); });
app.get('/api/batches/:code', auth(), (req, res) => {
  const [w, a] = scope(req.u), b = db.prepare(Q + (w ? w + ' AND' : ' WHERE') + ' b.code=?').get(...a, req.params.code.toUpperCase());
  if (!b) return bad(res, 'Batch not found or not assigned to you.', 404);
  b.checkpoints = db.prepare('SELECT stage,location,notes,by_name,at,hash FROM checkpoints WHERE batch_id=? ORDER BY id').all(b.id); res.json(b);
});
app.get('/api/batches/:code/qr', auth(), async (req, res, next) => {
  try {
    const code = req.params.code.toUpperCase(), [w, a] = scope(req.u);
    if (!db.prepare('SELECT 1 FROM batches b' + (w ? w + ' AND' : ' WHERE') + ' b.code=?').get(...a, code)) return bad(res, 'Batch not found or not assigned to you.', 404);
    res.json({ qr: await QR.toDataURL(code, { margin: 1, width: 300 }) });
  } catch (e) { next(e); }
});
app.get('/api/buyers', auth('officer'), (req, res) => res.json(db.prepare("SELECT id,name,org FROM users WHERE role='buyer'").all()));
app.get('/api/producers', auth('officer'), (req, res) => res.json(db.prepare('SELECT id,name,type,barangay FROM producers').all()));
app.get('/api/officer', auth('farmer'), (req, res) => res.json(db.prepare("SELECT name FROM users WHERE role='officer'").get()));
app.get('/api/activity', auth('officer'), (req, res) => res.json(db.prepare(
  'SELECT c.stage,c.location,c.by_name,c.at,b.code,b.product FROM checkpoints c JOIN batches b ON b.id=c.batch_id ORDER BY c.id DESC LIMIT 6').all()));

app.post('/api/batches', auth('officer'), (req, res) => {
  const d = req.body || {}, kg = +d.kg, rate = +d.rate, product = String(d.product || '').trim();
  if (!product || !d.harvest || !d.buyer_id) return bad(res, 'Please complete all required fields.');
  if (product.length > 80 || String(d.notes || '').length > 300) return bad(res, 'Product name or notes are too long.');
  if (!(kg > 0 && kg <= 100000) || !(rate > 0 && rate <= 100000)) return bad(res, 'Quantity and rate must be greater than zero and realistic.');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d.harvest) || isNaN(Date.parse(d.harvest))) return bad(res, 'Enter a valid harvest date.');
  if (d.harvest > new Date(Date.now() + 864e5).toISOString().slice(0, 10)) return bad(res, 'Harvest date cannot be in the future.');
  const brgy = brgyOf(d.barangay); if (!brgy) return bad(res, 'Choose a Cabuyao barangay from the list.');
  if (!db.prepare("SELECT 1 FROM users WHERE id=? AND role='buyer'").get(+d.buyer_id)) return bad(res, 'Choose a valid buyer.');
  let p;
  if (d.producer_id) { p = db.prepare('SELECT * FROM producers WHERE id=?').get(+d.producer_id); if (!p) return bad(res, 'Member not found.'); }
  else {
    const name = String(d.producer || '').trim(), mobile = d.mobile ? normMobile(d.mobile) : null;
    if (!name || name.length > 80) return bad(res, 'Enter the producer name.');
    if (!['Farmer', 'Fisherfolk'].includes(d.ptype)) return bad(res, 'Choose Farmer or Fisherfolk.');
    if (d.mobile && !mobile) return bad(res, 'Enter a valid mobile number, e.g. 0917 123 4567.');
    if (d.pin && !/^\d{6}$/.test(d.pin)) return bad(res, 'Member PIN must be 6 digits.');
    if (!!mobile !== !!d.pin) return bad(res, 'Mobile number and PIN go together: fill in both so the member can sign in, or leave both empty.');
    if (db.prepare('SELECT 1 FROM producers WHERE lower(name)=lower(?) AND barangay=?').get(name, brgy)) return bad(res, 'This member is already registered. Pick them from the "Existing member" list.');
    try { p = { id: db.prepare('INSERT INTO producers(name,type,barangay,mobile,pin_hash) VALUES(?,?,?,?,?)').run(name, d.ptype, brgy, mobile, d.pin ? bcrypt.hashSync(d.pin, 8) : null).lastInsertRowid }; }
    catch { return bad(res, 'That mobile number is already registered.'); }
  }
  const b = createBatch({ producer_id: p.id, buyer_id: +d.buyer_id, product, kg, barangay: brgy, harvest: d.harvest, rate, notes: String(d.notes || '').trim(), by: req.u.name });
  res.json({ code: b.code });
});
const STAGES = ['Weighing / packing', 'Transport scan', 'Cold storage', 'Buyer receiving'];
app.post('/api/batches/:code/checkpoints', auth('handler', 'officer'), (req, res) => {
  const b = db.prepare('SELECT * FROM batches WHERE code=?').get(req.params.code.toUpperCase()), d = req.body || {};
  if (!b) return bad(res, 'Batch not found.', 404);
  if (b.status === 'released') return bad(res, 'This batch is already delivered and closed.');
  if (!STAGES.includes(d.stage) || !d.location?.trim()) return bad(res, 'Choose a stage and enter the checkpoint location.');
  if (d.location.length > 100) return bad(res, 'Location is too long.');
  const loc = d.location.trim(), last = db.prepare('SELECT stage,location,at FROM checkpoints WHERE batch_id=? ORDER BY id DESC LIMIT 1').get(b.id);
  if (last && last.stage === d.stage && last.location.toLowerCase() === loc.toLowerCase() && Date.now() - Date.parse(last.at) < 6e4) return bad(res, 'This checkpoint was just recorded.');
  addCheckpoint(b, d.stage, loc, String(d.notes || '').slice(0, 300), req.u.name);
  db.prepare("UPDATE batches SET status='in_transit' WHERE id=?").run(b.id);
  db.prepare("UPDATE escrow SET status='held' WHERE batch_id=? AND status='awaiting_pickup'").run(b.id);
  res.json({ ok: true });
});
app.post('/api/batches/:code/confirm', auth('buyer'), (req, res) => {
  const b = db.prepare('SELECT * FROM batches WHERE code=? AND buyer_id=?').get(req.params.code.toUpperCase(), req.u.id);
  if (!b) return bad(res, 'Batch not assigned to you.', 404);
  if (b.status !== 'in_transit') return bad(res, 'Only in-transit batches can be confirmed.');
  const at = new Date().toISOString(), h = addCheckpoint(b, 'Receipt confirmed', req.u.org, 'Buyer confirmed delivery', req.u.name, at);
  db.prepare("UPDATE batches SET status='released' WHERE id=?").run(b.id);
  db.prepare("UPDATE escrow SET status='released',release_tx=?,released_at=? WHERE batch_id=?").run('0x' + h.slice(0, 40), at, b.id);
  res.json({ tx: '0x' + h.slice(0, 40) });
});
app.post('/api/assist', auth('farmer'), (req, res) => {
  const b = db.prepare('SELECT id FROM batches WHERE code=? AND producer_id=?').get(String((req.body || {}).code || '').toUpperCase(), req.u.id);
  if (!b) return bad(res, 'Batch not found.', 404);
  const at = new Date().toISOString();
  if (db.prepare('SELECT 1 FROM assist WHERE batch_id=? AND at>?').get(b.id, new Date(Date.now() - 3e5).toISOString())) return res.json({ ok: true, duplicate: true });
  db.prepare('INSERT INTO assist(batch_id,producer_id,note,at) VALUES(?,?,?,?)').run(b.id, req.u.id, 'Check-in request', at); res.json({ ok: true });
});
app.get('/api/assist', auth('officer'), (req, res) => res.json(db.prepare(
  'SELECT a.at,b.code,b.product,p.name producer,p.mobile FROM assist a JOIN batches b ON b.id=a.batch_id JOIN producers p ON p.id=a.producer_id ORDER BY a.id DESC LIMIT 5').all()));
// Recomputes the whole hash chain, so any edited or deleted checkpoint is detected.
app.get('/api/verify', auth('officer'), (req, res) => {
  const rows = db.prepare('SELECT c.*,b.code FROM checkpoints c JOIN batches b ON b.id=c.batch_id ORDER BY c.id').all(); let prev = '0'.repeat(64), broken = null;
  for (const r of rows) { if (r.prev !== prev || r.hash !== sha(prev + r.code + r.stage + r.location + r.at + r.by_name)) { broken = r.id; break; } prev = r.hash; }
  res.json({ records: rows.length, ok: broken === null, broken });
});
app.get('/api/reports', auth('officer'), (req, res) => {
  const n = s => one(s), stages = {};
  ['Registration', 'Weighing / packing', 'Transport scan', 'Cold storage', 'Receipt confirmed'].forEach(s => stages[s] = one('SELECT COUNT(DISTINCT batch_id) FROM checkpoints WHERE stage=?', s));
  const bar = {}; db.prepare('SELECT barangay,COUNT(*) c FROM batches GROUP BY barangay ORDER BY c DESC, barangay').all().forEach(r => bar[r.barangay] = r.c);
  res.json({ batches: n('SELECT COUNT(*) FROM batches'), checkpoints: n('SELECT COUNT(*) FROM checkpoints'), receipts: n("SELECT COUNT(*) FROM batches WHERE status='released'"),
    assists: n('SELECT COUNT(*) FROM assist'), stages, barangays: bar, avgMs: metrics.length ? +(metrics.reduce((a, b) => a + b, 0) / metrics.length).toFixed(2) : null });
});
app.use((req, res, next) => req.path.startsWith('/api') ? bad(res, 'Not found.', 404) : next());
app.use((err, req, res, next) => { console.error(err); bad(res, 'Something went wrong. Please try again.', 500); });
app.listen(process.env.PORT || 3000, () => console.log('AgriTracePay running at http://localhost:' + (process.env.PORT || 3000)));

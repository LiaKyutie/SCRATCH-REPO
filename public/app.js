// AgriTracePay frontend: hash-routed single page app, one render function per page.
const $ = s => document.querySelector(s), app = $('#app');
let U = JSON.parse(localStorage.getItem('u') || 'null'), T = localStorage.getItem('t'), cam = null, rid = 0;
const BARANGAYS = ['Baclaran', 'Banay-banay', 'Banlic', 'Barangay I (Poblacion)', 'Barangay II (Poblacion)', 'Barangay III (Poblacion)', 'Bigaa', 'Butong', 'Casile', 'Diezmo', 'Gulod', 'Mamatid', 'Marinig', 'Niugan', 'Pittland', 'Pulo', 'Sala', 'San Isidro'];
const localToday = () => { const d = new Date(), p = n => String(n).padStart(2, '0'); return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()); };
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const money = n => Number(n || 0).toLocaleString('en-PH', { minimumFractionDigits: 2 });
const when = t => new Date(t).toLocaleString('en-PH', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
const ST = { registered: 'Registered', in_transit: 'In transit', released: 'Released', held: 'Held', awaiting_pickup: 'Awaiting pickup' };
const pill = s => `<span class="pill ${s}">${ST[s]}</span>`;
function toast(m, bad) { const d = document.createElement('div'); d.className = bad ? 'bad' : ''; d.textContent = m; $('#toast').append(d); setTimeout(() => d.remove(), 3500); }
async function api(p, body) {
  const my = rid;
  const r = await fetch('/api' + p, { method: body ? 'POST' : 'GET', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + T }, body: body && JSON.stringify(body) });
  const d = await r.json().catch(() => ({}));
  if (r.status === 401 && U) { logout(); throw new Error(d.error); }
  if (!r.ok) throw new Error(d.error || 'Request failed');
  if (!body && my !== rid) throw new Error('__stale'); // user already navigated elsewhere: drop this page's late data
  return d;
}
const logout = () => { localStorage.removeItem('t'); localStorage.removeItem('u'); U = T = null; location.hash = '#/'; };
const go = h => { location.hash = h; };

const ROLES = {
  officer: { ic: '🧑‍💼', c: '#1b6b45', t: '#dff0e5', attr: 'type="email" inputmode="email"', label: 'Cooperative Officer', desc: 'Register batches, issue QR codes, and manage escrow.', login: 'Work email', ph: 'name@cooperative.ph', pw: 'Password', home: 'dashboard',
    hero: ['Every harvest.', 'One workspace.'], nav: [['dashboard', 'Dashboard'], ['batches', 'Batch records'], ['register', 'Register batch'], ['escrow', 'Escrow wallet'], ['reports', 'Reports']] },
  handler: { ic: '🚚', c: '#b45f06', t: '#fbe8cf', attr: 'autocapitalize="characters"', label: 'Logistics Handler', desc: 'Record product handling and transport checkpoints.', login: 'Handler ID', ph: 'HANDLER-000', pw: 'Password', home: 'queue',
    hero: ['Keep every journey', 'on track.'], nav: [['queue', 'Checkpoint queue'], ['scan', 'Scan batch QR']] },
  buyer: { ic: '🛒', c: '#2563a8', t: '#dce9f8', attr: 'type="email" inputmode="email"', label: 'Buyer', desc: 'Verify product history and confirm your delivery.', login: 'Email address', ph: 'name@example.com', pw: 'Password', home: 'queue',
    hero: ['Know the story', 'of your purchase.'], nav: [['queue', 'Verification queue'], ['scan', 'Scan batch QR'], ['history', 'Product history']] },
  farmer: { ic: '🌾', c: '#0f7b78', t: '#d5f0ee', attr: 'type="tel" inputmode="tel"', pwattr: 'inputmode="numeric" maxlength="6"', hint: 'Use the mobile number your cooperative officer registered, e.g. 0917 123 4567.', label: 'Farmer / Fisherfolk', desc: 'Follow your batches and payments. No wallet needed.', login: 'Registered mobile number', ph: '0917 123 4567', pw: 'Member PIN', home: 'harvest',
    hero: ['Your harvest.', 'Your progress.'], nav: [['harvest', 'My harvest'], ['history', 'Harvest history'], ['officer', 'Cooperative officer']] }
};
const header = '<div class="hdr"><b class="logo">🌱 AgriTracePay</b><span class="badge">Test network · mock mPHP token</span></div>';
const heroCard = (hl, sub) => `<div class="hero"><span class="badge">FOR FARMERS &amp; FISHERFOLK</span><h1>${hl[0]}<br>${hl[1]}</h1><p>${sub}</p>
 <div class="card" style="color:var(--ink);margin-top:30px"><span class="eyebrow">A clear path from origin to buyer</span><h2>Every batch, tracked</h2><p class="mut">Registered → Packed → In transit → Received. Payment is held safely until delivery is confirmed.</p></div></div>`;

function roleSelect() {
  app.innerHTML = header + `<div class="auth">${heroCard(['Every harvest.', 'A trusted journey.'], 'A blockchain-based product tracking and payment system for farmers and fisherfolk in Cabuyao.')}
  <div><span class="eyebrow">Welcome to AgriTracePay</span><h1>Choose your role</h1><p class="mut">Choose your user type to open your sign-in page.</p>
  ${Object.entries(ROLES).map(([k, r]) => `<a class="role" href="#/login/${k}" style="--rc:${r.c};--rt:${r.t}"><span class="ic" aria-hidden="true">${r.ic}</span><span><b>${r.label}</b><br><span class="mut">${r.desc}</span></span></a>`).join('')}</div></div>`;
}
function loginPage(role) {
  const r = ROLES[role]; if (!r) return go('#/');
  app.innerHTML = header + `<div class="auth">${heroCard(r.hero, r.desc)}<div><a href="#/">← All user roles</a><h1 style="margin-top:12px">${r.label} sign in</h1>
  <form id="f" novalidate><label for="l">${r.login}</label><input id="l" ${r.attr || ''} placeholder="${r.ph}" autocomplete="username" required>${r.hint ? `<p class="mut hint">${r.hint}</p>` : ''}
  <label for="s">${r.pw}</label><div class="pw"><input id="s" type="password" ${r.pwattr || ''} required autocomplete="current-password"><button type="button" id="tg" aria-label="Show or hide ${r.pw}">Show</button></div>
  <p id="e" class="err" role="alert"></p><button class="btn full" id="go">Sign in as ${r.label}</button></form></div></div>`;
  $('#tg').onclick = () => { const i = $('#s'), show = i.type === 'password'; i.type = show ? 'text' : 'password'; $('#tg').textContent = show ? 'Hide' : 'Show'; };
  $('#l').focus();
  $('#f').onsubmit = async e => { e.preventDefault(); const l = $('#l').value.trim().replace(/\s+/g, ''), s = $('#s').value;
    if (!l || !s) { $('#e').textContent = 'Please fill in all fields.'; return; }
    $('#go').disabled = true; $('#e').textContent = '';
    try {
      const d = await api('/login', { role, login: l, secret: s });
      T = d.token; U = d.user; localStorage.setItem('t', T); localStorage.setItem('u', JSON.stringify(U)); go('#/' + r.home);
    } catch (x) { $('#e').textContent = x.message; $('#go').disabled = false; } };
}
function shell(page, title, body) {
  const r = ROLES[U.role]; document.title = title + ' · AgriTracePay';
  app.innerHTML = `<div class="shell"><aside class="side"><div class="logo">🌱 AgriTracePay</div><span class="eyebrow">${esc(U.role === 'officer' ? 'Cabuyao Cooperative' : U.org)}</span>
  <nav class="nav" aria-label="Main">${r.nav.map(([k, l]) => `<a href="#/${k}" class="${k === page ? 'on' : ''}"${k === page ? ' aria-current="page"' : ''}>${l}</a>`).join('')}</nav>
  <div class="user"><div class="who"><b>${esc(U.name)}</b><br>${r.label}</div><a href="#" id="lo" class="btn alt">Log out</a></div></aside>
  <div><div class="top"><span class="mut">Workspace / <b style="color:var(--ink)">${title}</b></span><span class="badge">Test network · Chain ID 999</span><span class="mut">${new Date().toLocaleDateString('en-PH', { dateStyle: 'long' })}</span></div><main>${body}</main></div></div>`;
  $('#lo').onclick = e => { e.preventDefault(); logout(); };
  window.scrollTo(0, 0);
}
const head = (eb, t, sub, act = '') => `<div class="ph"><div><span class="eyebrow">${eb}</span><h1>${t}</h1><p class="mut">${sub}</p></div>${act}</div>`;
const table = (cols, rows) => { const lab = r => { let i = 0; return r.replace(/<td(?=[ >])/g, () => `<td data-label="${cols[i++] ?? ''}"`); };
  return `<div class="wrap"><table class="tbl"><tr class="hd">${cols.map(c => `<th>${c}</th>`).join('')}</tr>${rows.map(lab).join('') || `<tr><td colspan="${cols.length}" class="mut">No records yet.</td></tr>`}</table></div>`; };
const batchRow = b => `<tr><td><a class="mono" href="#/batch/${b.code}">${b.code}</a><br>${esc(b.product)}</td><td>${esc(b.producer)}<br><span class="mut">${b.ptype}</span></td><td>${esc(b.barangay)}</td><td>${b.kg} kg</td><td>${pill(b.status)}</td><td class="mono">${when(b.updated)}</td><td><a href="#/batch/${b.code}">View →</a></td></tr>`;
const BCOLS = ['Batch / product', 'Producer', 'Barangay', 'Quantity', 'Status', 'Updated', ''];

// ---------- Officer ----------
async function dashboard() {
  const [bs, act, asst] = await Promise.all([api('/batches'), api('/activity'), api('/assist')]), held = bs.filter(b => b.estatus === 'held'), sum = a => money(a.reduce((t, b) => t + b.amount, 0));
  shell('dashboard', 'Dashboard', head('Cooperative overview', `Good day, ${esc(U.name.split(' ')[0])}`, 'Keep every batch moving and every payment accounted for.', '<a class="btn" href="#/register">+ Register batch</a>') +
  `<div class="grid g4"><div class="card stat"><span class="mut">Batches recorded</span><b>${bs.length}</b></div><div class="card stat"><span class="mut">In transit</span><b>${bs.filter(b => b.status === 'in_transit').length}</b></div>
  <div class="card stat"><span class="mut">Delivered &amp; confirmed</span><b>${bs.filter(b => b.status === 'released').length}</b></div><div class="card stat"><span class="mut">Escrow held · mPHP</span><b>${sum(held)}</b></div></div>
  <div class="grid g21"><div class="card"><h2>Recent batches</h2>${table(['Batch / product', 'Producer', 'Status', 'Updated'], bs.slice(0, 4).map(b => `<tr><td><a class="mono" href="#/batch/${b.code}">${b.code}</a><br>${esc(b.product)}</td><td>${esc(b.producer)}</td><td>${pill(b.status)}</td><td class="mono">${when(b.updated)}</td></tr>`))}</div>
  <div class="card"><h2>Pending actions</h2>${asst.map(a => `<p><b>Check-in note from ${esc(a.producer)}</b><br><span class="mut">${a.code} · ${esc(a.product)} · ${when(a.at)}</span></p>`).join('')}${bs.filter(b => b.status !== 'released').map(b => `<p><b>${b.status === 'registered' ? 'Prepare batch for pickup' : 'Confirm buyer receipt'}</b><br><span class="mut">${b.code} · ${esc(b.product)}</span></p>`).join('') || '<p class="mut">All caught up.</p>'}</div></div>
  <div class="grid g21"><div class="card"><h2>Latest tracking activity</h2>${act.map(a => `<p><b>${esc(a.stage)}</b> <span class="mono mut">${when(a.at)}</span><br><span class="mut">${a.code} · ${esc(a.location)} · ${esc(a.by_name)}</span></p>`).join('')}</div>
  <div class="card dark"><span class="eyebrow" style="color:rgba(255,255,255,.78)">Cooperative escrow wallet</span><h1>${sum(held)}</h1><p>mPHP held · released ${sum(bs.filter(b => b.estatus === 'released'))}</p><a href="#/escrow" style="color:#fff">View escrow wallet →</a></div></div>`);
}
async function batches(f = 'all') {
  const bs = await api('/batches'), list = f === 'all' ? bs : bs.filter(b => b.status === f), held = bs.filter(b => b.estatus === 'held');
  shell('batches', 'Batch records', head('Cooperative workspace', 'Batch records', 'Follow every harvest from its origin to confirmed delivery.', '<a class="btn" href="#/register">+ Register batch</a>') +
  `<div class="tabs">${[['all', 'All batches'], ['registered', 'Registered'], ['in_transit', 'In transit'], ['released', 'Released']].map(([k, l]) => `<a href="#/batches/${k}" class="${k === f ? 'on' : ''}">${l}</a>`).join('')}</div>
  <div class="card">${table(BCOLS, list.map(batchRow))}<p class="mut">${list.length} of ${bs.length} batches</p></div>
  <div class="grid g3"><div class="card"><h2>Every batch has an origin</h2><p class="mut">${bs.length} batches from ${new Set(bs.map(b => b.producer)).size} producers.</p></div>
  <div class="card"><h2>Held in escrow</h2><p class="mut">${money(held.reduce((t, b) => t + b.amount, 0))} mPHP across ${held.length} batches.</p></div>
  <div class="card"><h2>Confirmed with confidence</h2><p class="mut">${bs.filter(b => b.status === 'released').length} deliveries confirmed.</p></div></div>`);
}
async function register() {
  const [buyers, prods] = await Promise.all([api('/buyers'), api('/producers')]), today = localToday();
  shell('register', 'Register batch', head('Cooperative workspace', 'Register batch', 'Register on behalf of a farmer or fisherfolk and preview the batch QR label.') +
  `<div class="grid g21"><form class="card" id="f" novalidate><h2>Harvest batch information</h2>
  <label for="pick">Existing member</label><select id="pick"><option value="">New member (fill in below)</option>${prods.map(p => `<option value="${p.id}">${esc(p.name)} · ${p.type} · ${esc(p.barangay)}</option>`).join('')}</select>
  <label for="producer">Producer name *</label><input id="producer" required maxlength="80"><div class="grid g2"><div><label for="ptype">Producer type *</label><select id="ptype"><option>Farmer</option><option>Fisherfolk</option></select></div>
  <div><label for="product">Product / harvest *</label><input id="product" required maxlength="80"></div><div><label for="barangay">Barangay (Cabuyao) *</label><select id="barangay" required><option value="">Choose barangay</option>${BARANGAYS.map(b => `<option>${b}</option>`).join('')}</select></div><div><label for="kg">Quantity (kg) *</label><input id="kg" type="number" inputmode="decimal" min="0.1" step="0.1" required></div>
  <div><label for="mobile">Producer mobile (for sign-in)</label><input id="mobile" type="tel" inputmode="tel" placeholder="0917 123 4567"></div><div><label for="pin">Member PIN, 6 digits (for sign-in)</label><input id="pin" inputmode="numeric" maxlength="6" pattern="\d{6}" autocomplete="off"></div></div>
  <p class="mut hint" id="mh">To give a new member their own account, fill in both the mobile number and the PIN. Leave both empty if they do not need to sign in.</p>
  <label for="buyer_id">Assigned buyer *</label><select id="buyer_id" required>${buyers.map(b => `<option value="${b.id}">${esc(b.name)} · ${esc(b.org)}</option>`).join('')}</select>
  <div class="grid g2"><div><label for="harvest">Harvest date *</label><input id="harvest" type="date" max="${today}" value="${today}" required></div><div><label for="rate">Value (mPHP/kg) *</label><input id="rate" type="number" inputmode="decimal" min="0.01" step="0.01" required></div></div>
  <p class="mut hint" id="tot"></p>
  <label for="notes">Notes</label><input id="notes" maxlength="300"><p id="e" class="err" role="alert"></p><button class="btn full" id="sub" style="margin-top:12px">Register batch &amp; generate QR label →</button></form>
  <div><div class="card"><h2>What happens next</h2><p class="mut">01 A unique batch code and QR label are issued.<br>02 An escrow entry is created from quantity × rate.<br>03 The registration checkpoint starts the batch history.</p></div>
  <div class="card tint"><b>No wallet needed for producers</b><p class="mut">Cooperative officers handle registration and blockchain tools on behalf of farmers and fisherfolk.</p></div></div></div>`);
  const total = () => { const v = +$('#kg').value * +$('#rate').value; $('#tot').textContent = v > 0 ? 'Held payment: ' + money(v) + ' mPHP' : ''; };
  $('#kg').oninput = $('#rate').oninput = total;
  $('#pick').onchange = () => { const p = prods.find(x => x.id == $('#pick').value), on = !!p;
    ['producer', 'ptype', 'mobile', 'pin'].forEach(k => { $('#' + k).disabled = on; });
    if (p) { $('#producer').value = p.name; $('#ptype').value = p.type; $('#barangay').value = BARANGAYS.find(b => b === p.barangay) || ''; $('#mobile').value = ''; $('#pin').value = ''; } else $('#producer').value = '';
    $('#mh').style.display = on ? 'none' : ''; };
  $('#f').onsubmit = async e => { e.preventDefault(); const d = {}; ['producer', 'ptype', 'product', 'barangay', 'kg', 'mobile', 'pin', 'buyer_id', 'harvest', 'rate', 'notes'].forEach(k => d[k] = $('#' + k).value);
    if ($('#pick').value) d.producer_id = $('#pick').value;
    if (!d.barangay) { $('#e').textContent = 'Choose a Cabuyao barangay from the list.'; return; }
    $('#sub').disabled = true; $('#e').textContent = '';
    try { const r = await api('/batches', d); toast('Batch registered: ' + r.code); go('#/preview/' + r.code); } catch (x) { $('#e').textContent = x.message; $('#sub').disabled = false; } };
}
async function preview(code) {
  const [b, q] = await Promise.all([api('/batches/' + code), api('/batches/' + code + '/qr')]);
  shell('register', 'Registration preview', head('Cooperative workspace', 'Batch registered', 'Print this label and attach it to the batch.') +
  `<div class="card" style="max-width:560px;margin:auto;text-align:center"><span class="eyebrow">Batch label</span><h1>${esc(b.product)}</h1><p class="mono mut">${b.code} · ${esc(b.producer)} · ${esc(b.barangay)}</p>
  <img class="qr" src="${q.qr}" alt="QR ${b.code}"><p>${b.kg} kg × ${money(b.rate)} mPHP/kg</p><h2 style="color:var(--g2)">Held payment: ${money(b.amount)} mPHP</h2>
  <div class="grid g3"><button class="btn alt" onclick="print()">Print label</button><a class="btn alt" href="#/register">Register another</a><a class="btn" href="#/batches">Batch records</a></div></div>`);
}
async function escrow() {
  const bs = await api('/batches'), s = k => bs.filter(b => b.estatus === k), sum = a => money(a.reduce((t, b) => t + b.amount, 0));
  shell('escrow', 'Escrow wallet', head('Cooperative workspace', 'Escrow wallet', 'Track mock held payments and confirmed releases without moving real pesos.') +
  `<div class="grid g4"><div class="card stat"><span class="mut">Held · mPHP</span><b>${sum(s('held'))}</b></div><div class="card stat"><span class="mut">Released</span><b>${sum(s('released'))}</b></div>
  <div class="card stat"><span class="mut">Awaiting pickup</span><b>${sum(s('awaiting_pickup'))}</b></div><div class="card stat"><span class="mut">Network</span><b>Test</b></div></div>
  <div class="card"><h2>Escrow entries</h2>${table(['Batch', 'Buyer', 'Amount · mPHP', 'Status', 'Release transaction'], bs.map(b => `<tr><td><a class="mono" href="#/batch/${b.code}">${b.code}</a></td><td>${esc(b.buyer)} · ${esc(b.buyer_org)}</td><td class="mono">${money(b.amount)}</td><td>${pill(b.estatus)}</td><td class="mono">${b.release_tx ? b.release_tx.slice(0, 8) + '…' + b.release_tx.slice(-4) : 'Pending receipt'}</td></tr>`))}</div>
  <div class="card tint">Held entries release only after the buyer confirms delivery. This is a mock token, not real currency.</div>`);
}
async function reports() {
  const [r, vf] = await Promise.all([api('/reports'), api('/verify')]), bar = o => Object.entries(o).map(([k, v]) => `<p>${esc(k)} <b style="float:right">${v}</b><span class="bar"><span style="width:${Math.min(100, v / Math.max(1, r.batches) * 100)}%"></span></span></p>`).join('') || '<p class="mut">No data yet.</p>';
  shell('reports', 'Reports', head('Cooperative workspace', 'Reports', 'A transparent view of cooperative activity, product movement, and prototype performance.') +
  `<div class="grid g4">${[['Batches recorded', r.batches], ['Checkpoint events', r.checkpoints], ['Confirmed receipts', r.receipts], ['Assistance requests', r.assists]].map(([l, v]) => `<div class="card stat"><span class="mut">${l}</span><b>${v}</b></div>`).join('')}</div>
  <div class="grid g2"><div class="card"><h2>Batches by barangay</h2>${bar(r.barangays)}</div><div class="card"><h2>Checkpoint coverage by stage</h2>${bar(r.stages)}</div></div>
  <div class="card"><h2>Prototype evaluation</h2><p><b>Record speed:</b> ${r.avgMs === null ? 'No writes measured since the server started.' : `average ${r.avgMs} ms per checkpoint write (measured since server start).`}</p>
  <p><b>Transaction cost:</b> No gas or peso charges on the test ledger.</p><p><b>Security:</b> Role-based access; each checkpoint is hash-linked to the previous record.</p><p><b>Ledger check:</b> ${vf.ok ? `<span class="pill released">✓ All ${vf.records} records verified</span>` : `<span class="pill registered">⚠ Chain broken at record #${vf.broken}</span>`}</p><p><b>Usability:</b> Officers assist producers; farmers do not manage wallets.</p></div>`);
}

// ---------- Shared: scan, detail ----------
const loadScanner = () => window.Html5Qrcode ? Promise.resolve() : new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'https://unpkg.com/html5-qrcode@2.3.8/html5-qrcode.min.js'; s.onload = ok; s.onerror = () => no(new Error('offline')); document.head.append(s); });
function scan(role) {
  const open = async c => { c = String(c).trim().toUpperCase(); $('#se').textContent = '';
    try { const b = await api('/batches/' + encodeURIComponent(c));
      if (role === 'handler' && b.status === 'released') throw new Error('This batch is already delivered and closed.');
      go(role === 'handler' ? '#/record/' + b.code : '#/batch/' + b.code); return true;
    } catch (x) { if (x.message !== '__stale') $('#se').textContent = x.message; return false; } };
  shell('scan', 'Scan batch QR', head(role === 'handler' ? 'Logistics handler' : 'Buyer verification', 'Scan QR code', 'Use your camera or type the batch code printed under the label.') +
  `<div class="scan"><h2>Align the batch label inside the frame</h2><div id="cam"></div><button class="btn" id="cb">Start camera</button><p style="opacity:.75">or enter the batch code</p>
  <form id="mf"><input id="mc" placeholder="AT-1001" required autocapitalize="characters" autocomplete="off" style="text-transform:uppercase" aria-label="Batch code"><br><br><button class="btn">Open batch</button></form><p id="se" class="err" role="alert"></p></div>`);
  $('#mf').onsubmit = e => { e.preventDefault(); open($('#mc').value); };
  $('#cb').onclick = async () => { try { await loadScanner(); cam = new Html5Qrcode('cam'); $('#cb').style.display = 'none';
    await cam.start({ facingMode: 'environment' }, { fps: 10, qrbox: 220 }, async t => { const c = cam; cam = null; await c.stop().catch(() => { }); if (!(await open(t))) $('#cb').style.display = ''; }); }
    catch { $('#cb').style.display = ''; toast('Camera unavailable. Enter the batch code instead.', true); } };
}
async function detail(code) {
  const b = await api('/batches/' + code), buyer = U.role === 'buyer', stages = ['Registration', 'Weighing / packing', 'Transport scan', 'Cold storage', 'Receipt confirmed'];
  const back = { officer: '#/batches', handler: '#/queue', buyer: '#/queue', farmer: '#/history' }[U.role];
  shell({ officer: 'batches', handler: 'queue', buyer: 'history', farmer: 'history' }[U.role], 'Batch ' + b.code, head(buyer ? 'Buyer verification' : 'Batch history', 'Verified product history', `${b.code} · ${esc(b.product)} — review the record${buyer ? ' before confirming delivery' : ''}`) +
  `<div class="grid g21"><div class="card"><div class="ph"><h2>Origin &amp; batch information</h2>${pill(b.status)}</div><div class="grid g2"><p><span class="eyebrow">Producer</span><br>${esc(b.producer)} · ${esc(b.ptype)}</p><p><span class="eyebrow">Barangay</span><br>${esc(b.barangay)}</p>
  <p><span class="eyebrow">Quantity</span><br>${b.kg} kg</p><p><span class="eyebrow">Harvest date</span><br>${esc(b.harvest)}</p><p><span class="eyebrow">Assigned buyer</span><br>${esc(b.buyer)} · ${esc(b.buyer_org)}</p></div>
  <h2>Recorded journey</h2><div class="tl">${b.checkpoints.map(c => `<div><span class="mono mut">${when(c.at)}</span><br><b>${esc(c.stage)}</b><br><span class="mut">${esc(c.location)} · ${esc(c.by_name)}${c.notes ? ' · ' + esc(c.notes) : ''}</span><br><span class="mono mut">record ${c.hash.slice(0, 10)}…</span></div>`).join('')}${b.status !== 'released' ? '<div class="wait"><b class="mut">Receipt confirmed</b><br><span class="mut">Waiting for the buyer to confirm delivery</span></div>' : ''}</div>
  ${b.notes ? `<p class="card tint">${esc(b.notes)}</p>` : ''}</div>
  <div><div class="card dark"><span class="eyebrow" style="color:rgba(255,255,255,.78)">Cooperative escrow · mPHP</span><h1>${money(b.amount)}</h1><b>${ST[b.estatus]}</b><p style="color:rgba(255,255,255,.78)">Mock payment only. No real peso movement.</p>${b.release_tx ? `<p class="mono">${b.release_tx}</p>` : ''}</div>
  ${buyer && b.status === 'in_transit' ? `<a class="btn full" href="#/confirm/${b.code}">Confirm receipt &amp; release →</a>` : buyer && b.status === 'registered' ? '<p class="card amb">This batch has not been picked up yet.</p>' : ''}
  <p><a href="${back}">← Back</a></p></div></div>`);
}
async function confirmPage(code) {
  const b = await api('/batches/' + code);
  if (b.status !== 'in_transit') { toast('This batch cannot be confirmed.', true); return go('#/batch/' + code); }
  shell('history', 'Confirm delivery', head('Buyer verification', 'Confirm delivery', 'Only confirm after you have physically received and checked the batch.') +
  `<div class="card" style="max-width:560px;margin:auto"><h1>Review before confirming</h1><p><span class="eyebrow">Batch</span><br>${b.code} · ${esc(b.product)}</p><p><span class="eyebrow">Producer</span><br>${esc(b.producer)} · ${esc(b.barangay)}</p>
  <p><span class="eyebrow">Quantity</span><br>${b.kg} kg</p><p><span class="eyebrow">Held payment to release</span><br><b style="color:var(--g2)">${money(b.amount)} mPHP</b></p>
  <div class="card amb">Test network: no real funds will move. Confirmation cannot be undone.</div><div class="grid g2"><a class="btn alt" href="#/batch/${b.code}">Cancel — review history</a><button class="btn" id="ok">Confirm receipt →</button></div></div>`);
  $('#ok').onclick = async e => { e.target.disabled = true; try { const r = await api('/batches/' + code + '/confirm', {}); receipt(b, r.tx); } catch (x) { toast(x.message, true); e.target.disabled = false; } };
}
function receipt(b, tx) {
  shell('history', 'Delivery receipt', head('Buyer verification', 'Delivery receipt', 'Buyer confirmation recorded.') +
  `<div class="card" style="max-width:560px;margin:auto"><span class="eyebrow">Receipt confirmed</span><h1>Delivery received.</h1><h2 style="color:var(--g2)">${money(b.amount)} mPHP</h2><p class="mut">Escrow released to the cooperative wallet (test network, mock token).</p>
  <p>${b.code} · ${esc(b.product)} · ${b.kg} kg</p><p class="mono">${tx}</p><a class="btn full" href="#/queue">Back to verification queue</a></div>`);
}

// ---------- Handler & Buyer ----------
async function queue() {
  const bs = await api('/batches'), open = bs.filter(b => b.status !== 'released'), h = U.role === 'handler', first = open[0];
  const feat = first ? `<div class="card"><span class="eyebrow">${h ? 'Ready for the next checkpoint' : 'Awaiting verification'}</span><h1>${esc(first.product)}</h1><p class="mono mut">${first.code} · ${first.kg} kg · ${esc(first.producer)}</p>
   ${h ? '' : `<p><b>Held payment: ${money(first.amount)} mPHP</b></p>`}<a class="btn full" href="#/${h ? 'record/' + first.code : 'scan'}">${h ? 'Record checkpoint →' : 'Scan QR & verify delivery →'}</a></div>` : '<div class="card">No batches waiting.</div>';
  const rel = bs.filter(b => b.status === 'released')[0];
  shell('queue', h ? 'Handler queue' : 'Buyer queue', head(h ? 'Logistics handler' : 'Buyer verification', h ? 'Checkpoint queue' : 'Verification queue', `${esc(U.name)} · ${esc(U.org)}`) +
  `${feat}<div class="card"><h2>${h ? 'Other cooperative batches' : 'Other deliveries'}</h2>${table(['Batch', 'Product', 'Status', ''], open.slice(1).map(b => `<tr><td><a class="mono" href="#/batch/${b.code}">${b.code}</a></td><td>${esc(b.product)} · ${b.kg} kg</td><td>${pill(b.status)}</td><td><a href="#/${h ? 'record/' : 'batch/'}${b.code}">${h ? 'Record' : 'View'} →</a></td></tr>`))}</div>
  ${!h && rel ? `<div class="card"><h2>Recent confirmed receipt</h2><p>${rel.code} · ${esc(rel.product)} — <b style="color:var(--g2)">${money(rel.amount)} mPHP released</b></p><p class="mono mut">${rel.release_tx}</p></div>` : ''}`);
}
async function record(code, done) {
  const b = await api('/batches/' + code);
  if (b.status === 'released') { toast('Batch already delivered.', true); return go('#/queue'); }
  shell('scan', 'Record checkpoint', head('Logistics handler', 'Record checkpoint', 'Review the batch, then record the handling checkpoint.') +
  `<div class="card tint"><h2>${esc(b.product)} · ${b.code}</h2>${b.kg} kg · ${esc(b.producer)} · ${esc(b.barangay)} · ${ST[b.status]}</div>
  <form class="card" id="f"><h2>Checkpoint details</h2><label>Stage *</label><select id="stage"><option>Weighing / packing</option><option selected>Transport scan</option><option>Cold storage</option><option>Buyer receiving</option></select>
  <label>Checkpoint location *</label><input id="loc" required maxlength="100" placeholder="e.g. City transport terminal"><label>Handler notes</label><textarea id="notes" rows="3" maxlength="300"></textarea>
  <p class="mut">${esc(U.name)} · date and time are stamped automatically.</p><p id="e" class="err" role="alert"></p><button class="btn full" id="sub">Record checkpoint →</button></form>`);
  $('#f').onsubmit = async e => { e.preventDefault(); $('#sub').disabled = true; try { await api(`/batches/${code}/checkpoints`, { stage: $('#stage').value, location: $('#loc').value, notes: $('#notes').value });
    toast('Checkpoint recorded'); shell('queue', 'Checkpoint confirmation', head('Logistics handler', 'Checkpoint recorded', 'The next handoff is saved.') + `<div class="card" style="max-width:560px;margin:auto"><h1>The next handoff is recorded.</h1><p>${b.code} · ${esc(b.product)}</p><a class="btn full" href="#/queue">Back to queue</a></div>`);
  } catch (x) { $('#e').textContent = x.message; $('#sub').disabled = false; } };
}

// ---------- Farmer ----------
const PLAIN = { registered: 'Registered, waiting for pickup', in_transit: 'On the way to the buyer', released: 'Delivered and confirmed' };
async function harvest() {
  const bs = await api('/batches'), b = bs[0];
  shell('harvest', 'My harvest', head('Farmer / Fisherfolk · assisted view', 'Your harvest batch', b ? `${esc(b.product)} · Brgy. ${esc(b.barangay)}` : 'No batches yet') + (!b ? '<div class="card">Your cooperative officer has not registered a batch for you yet.</div>' :
  `<div class="card"><span class="mono mut">${b.code} · ${b.kg} kg</span><h1 style="color:var(--g2)">${PLAIN[b.status]}</h1><p class="mut">Last update: ${when(b.updated)}</p><a class="btn full" href="#/batch/${b.code}">See your harvest history →</a></div>
  <div class="grid g2"><div class="card tint"><h2>Your held payment</h2><h1>${money(b.amount)} mPHP</h1><p class="mut">${b.estatus === 'released' ? 'Released to your cooperative.' : 'The cooperative marks this payment for release once the buyer confirms receipt.'} Mock token, not real pesos.</p></div>
  <div class="card amb"><h2>You do not need a digital wallet</h2><p>Your cooperative officer records your harvest and prepares the batch label. Handlers record checkpoints.</p><a class="btn alt" href="#/officer">Contact cooperative officer</a></div></div>${bs.length > 1 ? `<div class="card"><h2>Your other batches</h2>${table(['Batch', 'Product', 'Status', ''], bs.slice(1).map(x => `<tr><td class="mono">${x.code}</td><td>${esc(x.product)} · ${x.kg} kg</td><td>${pill(x.status)}</td><td><a href="#/batch/${x.code}">Journey →</a></td></tr>`))}</div>` : ''}`));
}
async function fhistory() {
  const bs = await api('/batches');
  shell('history', 'Harvest history', head('Farmer / Fisherfolk', 'Where is my produce?', 'Follow your harvest in plain language.') +
  `<div class="card">${table(['Batch', 'Product', 'Quantity', 'Status', ''], bs.map(b => `<tr><td class="mono">${b.code}</td><td>${esc(b.product)}</td><td>${b.kg} kg</td><td>${pill(b.status)}</td><td><a href="#/batch/${b.code}">Journey →</a></td></tr>`))}</div>`);
}
async function officerPage(sent) {
  const [o, bs] = await Promise.all([api('/officer'), api('/batches')]), b = bs.find(x => x.status !== 'released') || bs[0];
  shell('officer', 'Cooperative support', head('Farmer / Fisherfolk · assisted view', 'Your cooperative officer', 'Ask for help with your harvest batch or held payment.') +
  `<div class="card"><h1>${esc(o.name)}</h1><p><b style="color:var(--g2)">Cooperative Officer</b><br>Cabuyao Cooperative</p>${b ? `<p><span class="eyebrow">Your batch</span><br>${b.code} · ${esc(b.product)}</p><p><span class="eyebrow">Held amount</span><br>${money(b.amount)} mPHP · ${ST[b.estatus]}</p>
  <button class="btn full" id="n">Send check-in note →</button>` : '<p class="mut">No batch to ask about yet.</p>'}</div>`);
  if (b) $('#n').onclick = async () => { $('#n').disabled = true; try { const r = await api('/assist', { code: b.code }); toast(r.duplicate ? 'Your note was already sent a moment ago. ' + o.name + ' will see it.' : 'Check-in note sent to ' + o.name); } catch (x) { toast(x.message, true); } setTimeout(() => { const n = $('#n'); if (n) n.disabled = false; }, 4000); };
}

// ---------- Router ----------
async function route() {
  rid++; document.body.dataset.role = U ? U.role : '';
  if (cam) { cam.stop().catch(() => { }); cam = null; }
  const [, p, a] = (location.hash || '#/').split('/');
  if (!U) { if (p === 'login' && ROLES[a]) document.body.dataset.role = a; document.title = 'AgriTracePay'; return p === 'login' ? loginPage(a) : roleSelect(); }
  if (!p || p === 'login') return go('#/' + ROLES[U.role].home);
  const R = U.role, pages = {
    officer: { dashboard, batches: () => batches(a || 'all'), register, preview: () => preview(a), escrow, reports, batch: () => detail(a) },
    handler: { queue, scan: () => scan('handler'), record: () => record(a), batch: () => detail(a) },
    buyer: { queue, scan: () => scan('buyer'), history: async () => { const bs = await api('/batches'); shell('history', 'Product history', head('Buyer verification', 'Product history', 'All deliveries assigned to you.') + `<div class="card">${table(BCOLS, bs.map(batchRow))}</div>`); }, batch: () => detail(a), confirm: () => confirmPage(a) },
    farmer: { harvest, history: fhistory, officer: officerPage, batch: () => detail(a) }
  };
  const fn = pages[R][p]; if (!fn) return go('#/' + ROLES[R].home);
  try { await fn(); } catch (x) { if (x.message === '__stale') return; toast(x.message, true); if (!$('.shell')) go('#/' + ROLES[R].home); }
}
addEventListener('hashchange', route); route();

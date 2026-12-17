// ERSO Ngarkesat ↔ Google Sheet
// Ngjite të gjithë këtë kod te Google Sheet → Extensions → Apps Script, pastaj Deploy → New deployment → Web app.
// Mos e ndrysho Sheet-in me dorë: ndryshimet bëji nga aplikacioni, Sheet-i plotësohet vetë.

const FJALEKALIMI = '__FJALEKALIMI__';

const num = v => { const n = parseFloat(String(v == null ? '' : v).replace(/[^\d.,\-]/g, '').replace(',', '.')); return isFinite(n) ? n : ''; };
const tekst = v => (v == null || v === '' ? '' : "'" + v); // që Sheets të mos e kthejë 069... në numër
const MENYRA = {detar: 'Detar', ajror: 'Ajror', tren: 'Tren'};

const TABS = {
  item: {name: 'Ngarkesat', cols: [
    ['Përshkrimi', d => d.pershkrimi || ''],
    ['Lloji', d => d.lloji === 'makine' ? 'Makinë' : 'Mall'],
    ['Klienti', d => tekst(d.klienti)],
    ['Kodi', d => d.kodi || ''],
    ['Transporti', d => MENYRA[d.menyra] || 'Detar'],
    ['Kontejneri', (d, emrat) => emrat[d.kontejner] || ''],
    ['Statusi', d => ({furnitor: 'Te furnitori', magazine: 'Në magazinë', kontejner: 'Në kontejner'})[d.status] || ''],
    ['CBM', d => num(d.cbm)],
    ['Pesha kg', d => num(d.kg)],
    ['Transport brendshëm $', d => num(d.tb)],
    ['Transport $', d => num(d.td)],
    ['Kosto lokale $', d => num(d.kl)],
    ['Shkarkimi $', d => num(d.shkarkimi)],
    ['Çmimi $', d => num(d.cmimi)],
    ['Totali $', d => ['tb', 'td', 'kl', 'shkarkimi'].concat(d.lloji === 'makine' ? ['cmimi'] : []).reduce((a, k) => a + (Number(num(d[k])) || 0), 0)],
    ['Paguar $', d => num(d.paguar)],
    ['Furnitori', d => tekst(d.furnitori)],
    ['Marka', d => d.marka || ''],
    ['Tipi', d => d.tipi || ''],
    ['Viti', d => d.viti || ''],
    ['Ngjyra', d => d.ngjyra || ''],
    ['Shasia', d => d.shasia || ''],
    ['Data', d => d.data || ''],
    ['Shënime', d => d.shenime || '']]},
  cont: {name: 'Kontejnerët', cols: [
    ['Emri', d => d.emri || ''],
    ['Transporti', d => MENYRA[d.menyra] || 'Detar'],
    ['Lloji', d => d.lloji || ''],
    ['Kapaciteti CBM', d => num(d.kapaciteti)],
    ['Kosto $', d => num(d.kosto)],
    ['Nisja', d => d.nisja || ''],
    ['Arrin', d => d.eta || ''],
    ['Statusi', d => ({hapur: 'Hapur', mbyllur: 'Mbyllur', mberritur: 'Mbërritur'})[d.status] || ''],
    ['Shënime', d => d.shenime || '']]},
  opt: {name: 'Tarifat', cols: [
    ['Detar $/CBM', d => num(d.detar)],
    ['Tren $/CBM', d => num(d.tren)],
    ['Ajror $/kg', d => num(d.ajror)],
    ['Minimumi CBM', d => num(d.min)]]}
};
const TECH = ['id', 'rev', 'ndryshuar', 'fshire', 'te_dhenat'];

function out(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

function doGet() {
  return out({ok: true, app: 'erso-ngarkesat'});
}

const headOf = t => TABS[t].cols.map(c => c[0]).concat(TECH);

function sheetOf(ss, t) {
  const tab = TABS[t];
  let sh = ss.getSheetByName(tab.name);
  if (!sh) {
    sh = ss.insertSheet(tab.name);
    const head = headOf(t);
    sh.getRange(1, 1, 1, head.length).setValues([head]).setFontWeight('bold');
    sh.setFrozenRows(1);
    sh.hideColumns(tab.cols.length + 1, TECH.length);
  }
  return sh;
}

function load(ss, t) {
  const sh = sheetOf(ss, t);
  const values = sh.getDataRange().getValues();
  // kolonat teknike gjenden sipas emrit, që Sheet-et e krijuara me një version më të vjetër të lexohen njësoj
  const head = values[0].map(String), n = head.indexOf('id') >= 0 ? head.indexOf('id') : TABS[t].cols.length;
  const relayout = head.join('|') !== headOf(t).join('|');
  const list = [], map = {};
  for (let i = 1; i < values.length; i++) {
    const row = values[i], id = String(row[n] || '');
    if (!id) continue;
    let data = {};
    try { data = JSON.parse(row[n + 4] || '{}'); } catch (e) {}
    const rec = {id, rev: Number(row[n + 1]) || 0, u: Number(row[n + 2]) || 0, del: row[n + 3] === 'po', data};
    list.push(rec); map[id] = rec;
  }
  return {sh, list, map, dirty: relayout && list.length > 0, relayout, oldWidth: head.length};
}

function write(t, db, emrat) {
  const cols = TABS[t].cols;
  if (db.relayout) {
    const head = headOf(t), w = Math.max(head.length, db.oldWidth);
    db.sh.showColumns(1, w);
    db.sh.getRange(1, 1, 1, w).setValues([head.concat(Array(w - head.length).fill(''))]).setFontWeight('bold');
    db.sh.hideColumns(cols.length + 1, TECH.length);
    if (w > head.length && db.list.length) db.sh.getRange(2, head.length + 1, db.list.length, w - head.length).setValues(db.list.map(() => Array(w - head.length).fill('')));
  }
  if (!db.list.length) return;
  const rows = db.list.map(r => {
    const view = r.del ? cols.map((c, i) => (i === 0 ? '(fshirë)' : '')) : cols.map(c => c[1](r.data, emrat));
    return view.concat([tekst(r.id), r.rev, r.u, r.del ? 'po' : '', r.del ? '' : JSON.stringify(r.data)]);
  });
  db.sh.getRange(2, 1, rows.length, rows[0].length).setValues(rows);
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  lock.waitLock(25000);
  try {
    const req = JSON.parse(e.postData.contents);
    if (req.key !== FJALEKALIMI) return out({ok: false, error: 'fjalekalimi'});
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const props = PropertiesService.getScriptProperties();
    let rev = Number(props.getProperty('rev') || 0);
    const db = {item: load(ss, 'item'), cont: load(ss, 'cont'), opt: load(ss, 'opt')};

    for (const c of req.changes || []) {
      const d = db[c.t];
      if (!d || !c.id) continue;
      const cur = d.map[c.id];
      if (cur && cur.u > c.u) continue; // telefoni tjetër e ka ndryshuar më vonë
      rev++;
      const rec = {id: c.id, rev, u: Number(c.u) || 0, del: !!c.del, data: c.del ? {} : (c.data || {})};
      if (cur) d.list[d.list.indexOf(cur)] = rec; else d.list.push(rec);
      d.map[c.id] = rec; d.dirty = true;
    }
    props.setProperty('rev', String(rev));

    const emrat = {};
    db.cont.list.forEach(r => { if (!r.del) emrat[r.id] = r.data.emri || ''; });
    if (db.cont.dirty) write('cont', db.cont, emrat);
    if (db.item.dirty || db.cont.dirty) write('item', db.item, emrat);
    if (db.opt.dirty) write('opt', db.opt, emrat);

    const since = Number(req.since) || 0, records = [];
    for (const t of ['opt', 'cont', 'item']) db[t].list.forEach(r => {
      if (r.rev > since) records.push({t, id: r.id, rev: r.rev, u: r.u, del: r.del, data: r.data});
    });
    return out({ok: true, rev, records});
  } finally {
    lock.releaseLock();
  }
}

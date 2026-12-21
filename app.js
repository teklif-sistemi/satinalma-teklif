// Teklif hazırlama: tamamen tarayıcıda çalışır, hiçbir veri dışarı gönderilmez.
{
const $ = id => document.getElementById(id);
const LIBS = { xlsx: 'lib/xlsx.full.min.js', exceljs: 'lib/exceljs.min.js', jszip: 'lib/jszip.min.js' };
const loaded = {};
function lib(name) {
  return loaded[name] ||= new Promise((ok, no) => {
    const s = document.createElement('script');
    s.src = LIBS[name]; s.onload = ok; s.onerror = () => { delete loaded[name]; no(new Error('Kütüphane yüklenemedi: ' + name)); };
    document.head.appendChild(s);
  });
}

// ---- state
let tuk = [];          // [{ad, birim, miktar, key}]
let meta = null;       // {count, file, savedAt, chunks}
let items = [];        // [{ad, birim, miktar}]
let firmText = '';
const dl = true;
const KEY = 'satinalma-teklif.';
const store = {
  get(k) { try { return JSON.parse(localStorage.getItem(KEY + k)); } catch (e) { return null; } },
  set(k, v) { try { localStorage.setItem(KEY + k, JSON.stringify(v)); return true; } catch (e) { return false; } }
};

const fmt = n => (Math.round(n * 100) / 100).toLocaleString('tr-TR', { maximumFractionDigits: 2 });
const norm = s => String(s).toLocaleUpperCase('tr-TR').replace(/[İI]/g, 'I').replace(/Ş/g, 'S').replace(/Ğ/g, 'G').replace(/Ü/g, 'U').replace(/Ö/g, 'O').replace(/Ç/g, 'C').replace(/\s+/g, ' ').trim();
const msg = (t, err) => { $('msg').textContent = t; $('msg').className = err ? 'err' : ''; };

function setTuk(rows) { tuk = rows.map(r => ({ ad: r[0], birim: r[1], miktar: r[2], key: norm(r[0]) })); }

function showData() {
  const has = tuk.length > 0;
  $('upload').classList.toggle('hidden', has);
  $('work').classList.toggle('hidden', !has);
  $('change').classList.toggle('hidden', !has);
  $('dataTxt').textContent = has
    ? `Tüketim listesi: ${meta?.file || 'yüklü'} · ${tuk.length.toLocaleString('tr-TR')} ürün` + (meta?.savedAt ? ` · ${new Date(meta.savedAt).toLocaleDateString('tr-TR')}` : '')
    : 'Tüketim listesi henüz yüklenmedi.';
}

// ---- parse consumption file
async function readFile(f) {
  $('dataTxt').textContent = 'Dosya okunuyor…';
  try {
    await lib('xlsx');
    const wb = XLSX.read(await f.arrayBuffer(), { type: 'array' });
    const raw = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: '' });
    let start = 0, cA = 0, cB = 1, cC = 2;
    for (let i = 0; i < Math.min(raw.length, 15); i++) {
      const r = raw[i].map(v => norm(v));
      const a = r.findIndex(v => v.startsWith('MAL AD'));
      if (a >= 0) { start = i + 1; cA = a; cB = r.findIndex(v => v === 'BIRIM'); cC = r.findIndex(v => v === 'MIKTAR'); if (cB < 0) cB = a + 1; if (cC < 0) cC = a + 2; break; }
    }
    const map = new Map();
    for (const r of raw.slice(start)) {
      const ad = String(r[cA] ?? '').replace(/\s+/g, ' ').trim();
      const m = typeof r[cC] === 'number' ? r[cC] : parseFloat(String(r[cC]).replace(/\./g, '').replace(',', '.'));
      if (!ad || !isFinite(m)) continue;
      const birim = String(r[cB] ?? '').trim();
      const k = norm(ad) + '|' + norm(birim);
      const e = map.get(k);
      if (e) e[2] += m; else map.set(k, [ad, birim, m]);
    }
    const rows = [...map.values()].map(r => [r[0], r[1], Math.round(r[2] * 10000) / 10000]);
    if (!rows.length) throw new Error('Dosyada ürün bulunamadı. Sütunlar Mal Adı / Birim / Miktar olmalı.');
    setTuk(rows);
    meta = { count: rows.length, file: f.name, savedAt: Date.now() };
    showData();
    await saveTuk(rows);
  } catch (e) {
    showData();
    $('dataTxt').textContent = 'Dosya okunamadı: ' + e.message;
  }
}

// ---- persistence (sadece bu tarayıcıda, localStorage)
async function saveTuk(rows) {
  if (!store.set('tuk', rows.map(r => r.join('\t'))) || !store.set('meta', meta))
    $('dataTxt').textContent += ' · tarayıcı kaydetmeye izin vermedi, sayfa kapanınca tekrar yüklemeniz gerekir';
}
function loadTuk() {
  const rows = store.get('tuk'), m = store.get('meta');
  if (!Array.isArray(rows) || !rows.length) return false;
  meta = m || null;
  setTuk(rows.map(line => { const [a, b, c] = line.split('\t'); return [a, b, Number(c)]; }));
  return true;
}
let draftT = null;
function saveDraft() { clearTimeout(draftT); draftT = setTimeout(() => store.set('taslak', { items, firmText }), 400); }

// ---- search (çoklu seçim)
let sugList = [], sugOn = 0;
const picked = new Map();
const kOf = t => t.ad + '|' + t.birim;
const inList = t => items.some(i => i.ad === t.ad && i.birim === t.birim);
function search(q) {
  const words = norm(q).split(' ').filter(Boolean);
  if (!words.length) return [];
  const out = [];
  for (const t of tuk) if (words.every(w => t.key.includes(w))) out.push(t);
  const first = words[0];
  out.sort((a, b) => (b.key.startsWith(first) - a.key.startsWith(first)) || b.miktar - a.miktar);
  return out.slice(0, 200);
}
function renderPickbar() {
  const n = picked.size, free = sugList.filter(t => !inList(t));
  const allOn = free.length > 0 && free.every(t => picked.has(kOf(t)));
  $('pickInfo').textContent = n ? n + ' ürün seçili' : sugList.length + ' sonuç' + (sugList.length === 200 ? ' (ilk 200)' : '');
  $('pickAdd').textContent = n ? `Seçilenleri ekle (${n})` : 'Seçilenleri ekle';
  $('pickAdd').disabled = !n;
  $('pickAll').textContent = allOn ? 'Seçimi kaldır' : 'Tümünü seç';
  $('pickAll').disabled = !free.length;
}
function renderSug() {
  const ul = $('sug');
  ul.textContent = '';
  if (!$('q').value.trim()) { $('pick').style.display = 'none'; return; }
  if (!sugList.length) {
    const li = document.createElement('li'); li.className = 'none'; li.textContent = 'Bu adla ürün yok.'; ul.appendChild(li);
  }
  sugList.forEach((t, i) => {
    const li = document.createElement('li');
    li.setAttribute('role', 'option');
    const box = document.createElement('span'); box.className = 'box';
    const a = document.createElement('span'); a.className = 'nm';
    const b = document.createElement('span'); b.className = 'qt'; b.textContent = fmt(t.miktar) + ' ' + t.birim;
    li.append(box, a, b);
    paint(li, t, i);
    li.addEventListener('mousedown', e => {
      e.preventDefault();
      if (inList(t)) return;
      toggle(t);
      sugOn = i;
      repaint();
    });
    ul.appendChild(li);
  });
  $('pick').style.display = 'block';
  renderPickbar();
  ul.children[sugOn]?.scrollIntoView({ block: 'nearest' });
}
function paint(li, t, i) {
  const has = inList(t), chk = picked.has(kOf(t));
  li.setAttribute('aria-selected', chk || has);
  li.className = [i === sugOn && 'on', chk && 'chk', has && 'has'].filter(Boolean).join(' ');
  li.children[0].textContent = chk || has ? '✓' : '';
  li.children[1].textContent = t.ad + (has ? ' · listede' : '');
}
function repaint() { [...$('sug').children].forEach((li, i) => sugList[i] && paint(li, sugList[i], i)); renderPickbar(); }
function toggle(t) { const k = kOf(t); if (picked.has(k)) picked.delete(k); else picked.set(k, t); }
function addMany(list) {
  let n = 0;
  for (const t of list) if (!inList(t)) { items.push({ ad: t.ad, birim: t.birim, miktar: t.miktar }); n++; }
  picked.clear();
  $('q').value = ''; sugList = []; renderSug(); renderRows(); saveDraft(); $('q').focus();
  msg(n ? n + ' ürün listeye eklendi.' : 'Seçilen ürünler zaten listede.');
}
$('pickAdd').addEventListener('mousedown', e => e.preventDefault());
$('pickAll').addEventListener('mousedown', e => e.preventDefault());
$('pickAdd').addEventListener('click', () => addMany([...picked.values()]));
$('pickAll').addEventListener('click', () => {
  const free = sugList.filter(t => !inList(t));
  const allOn = free.every(t => picked.has(kOf(t)));
  for (const t of free) allOn ? picked.delete(kOf(t)) : picked.set(kOf(t), t);
  repaint();
});
$('q').addEventListener('input', () => { sugList = search($('q').value); sugOn = 0; renderSug(); });
$('q').addEventListener('keydown', e => {
  if (e.key === 'ArrowDown') { e.preventDefault(); sugOn = Math.min(sugOn + 1, sugList.length - 1); repaint(); $('sug').children[sugOn]?.scrollIntoView({ block: 'nearest' }); }
  else if (e.key === 'ArrowUp') { e.preventDefault(); sugOn = Math.max(sugOn - 1, 0); repaint(); $('sug').children[sugOn]?.scrollIntoView({ block: 'nearest' }); }
  else if (e.key === 'Enter') {
    e.preventDefault();
    if (picked.size) addMany([...picked.values()]);
    else if (sugList[sugOn] && !inList(sugList[sugOn])) addMany([sugList[sugOn]]);
  }
  else if (e.key === 'Escape') { $('q').value = ''; sugList = []; picked.clear(); renderSug(); }
});
$('q').addEventListener('blur', () => setTimeout(() => { if (document.activeElement !== $('q')) $('pick').style.display = 'none'; }, 150));
$('q').addEventListener('focus', () => { if ($('q').value.trim()) renderSug(); });

// ---- rows
function renderRows() {
  const tb = $('rows');
  tb.textContent = '';
  if (!items.length) {
    const tr = document.createElement('tr'); const td = document.createElement('td'); td.colSpan = 5; td.className = 'empty';
    td.textContent = 'Henüz ürün yok. Yukarıdan ürün adını yazıp seçin.'; tr.appendChild(td); tb.appendChild(tr);
  }
  items.forEach((it, i) => {
    const tr = document.createElement('tr');
    tr.dataset.i = i;
    const h = document.createElement('td'); h.className = 'h';
    const grip = document.createElement('button'); grip.type = 'button'; grip.className = 'drag';
    grip.title = 'Sürükleyerek sırayı değiştirin (klavyede yukarı/aşağı ok)';
    grip.setAttribute('aria-label', it.ad + ' sırasını değiştir');
    grip.innerHTML = '<svg viewBox="0 0 14 20" aria-hidden="true"><circle cx="4" cy="4" r="1.8"/><circle cx="10" cy="4" r="1.8"/><circle cx="4" cy="10" r="1.8"/><circle cx="10" cy="10" r="1.8"/><circle cx="4" cy="16" r="1.8"/><circle cx="10" cy="16" r="1.8"/></svg>';
    grip.addEventListener('pointerdown', e => startDrag(e, tr, grip));
    grip.addEventListener('keydown', e => {
      const to = e.key === 'ArrowUp' ? i - 1 : e.key === 'ArrowDown' ? i + 1 : -1;
      if (to < 0 || to >= items.length) return;
      e.preventDefault();
      items.splice(to, 0, items.splice(i, 1)[0]);
      renderRows(); saveDraft();
      $('rows').children[to]?.querySelector('.drag')?.focus();
    });
    h.appendChild(grip);
    const a = document.createElement('td'); a.textContent = it.ad;
    const u = document.createElement('td'); u.className = 'u'; u.textContent = it.birim;
    const n = document.createElement('td'); n.className = 'n';
    const inp = document.createElement('input'); inp.type = 'number'; inp.step = 'any'; inp.min = '0'; inp.value = it.miktar; inp.id = 'm' + i;
    inp.setAttribute('aria-label', it.ad + ' miktarı');
    inp.addEventListener('change', () => { const v = parseFloat(inp.value); it.miktar = isFinite(v) ? v : 0; saveDraft(); });
    n.appendChild(inp);
    const x = document.createElement('td'); x.className = 'x';
    const del = document.createElement('button'); del.type = 'button'; del.textContent = '×'; del.title = 'Çıkar'; del.setAttribute('aria-label', it.ad + ' çıkar');
    del.addEventListener('click', () => { items.splice(i, 1); renderRows(); saveDraft(); });
    x.appendChild(del);
    tr.append(h, a, u, n, x);
    tb.appendChild(tr);
  });
  $('count').textContent = items.length + ' ürün' + (items.length > 84 ? ' · şablon 84 satır, fazlası için satır eklenir' : '');
  renderFirms();
}

// ---- sürükle bırak ile sıralama (fare ve dokunmatik)
let drag = null;
function startDrag(e, tr, grip) {
  if (e.button !== undefined && e.button !== 0) return;
  e.preventDefault();
  drag = { tr, grip, id: e.pointerId, y: e.clientY, raf: 0 };
  tr.classList.add('dragging');
  document.body.classList.add('sorting');
  window.addEventListener('pointermove', moveDrag);
  window.addEventListener('pointerup', endDrag);
  window.addEventListener('pointercancel', endDrag);
  drag.raf = requestAnimationFrame(autoScroll);
}
function placeAt(y) {
  // Sürüklenen satır DOM'dan hiç çıkarılmaz; komşu satırlar onun üstüne/altına taşınır.
  // Böylece tarayıcı fareyi/parmağı takip etmeyi bırakmaz.
  const tr = drag.tr, tb = tr.parentNode;
  for (let guard = 0; guard < 500; guard++) {
    const prev = tr.previousElementSibling, next = tr.nextElementSibling;
    if (prev && y < prev.getBoundingClientRect().top + prev.offsetHeight / 2) tb.insertBefore(prev, next);
    else if (next && y > next.getBoundingClientRect().top + next.offsetHeight / 2) tb.insertBefore(next, tr);
    else break;
  }
}
function moveDrag(e) { if (drag && e.pointerId === drag.id) { drag.y = e.clientY; placeAt(drag.y); } }
function autoScroll() {
  if (!drag) return;
  const edge = 70, h = window.innerHeight;
  const dy = drag.y < edge ? -12 : drag.y > h - edge ? 12 : 0;
  if (dy) { window.scrollBy(0, dy); placeAt(drag.y); }
  drag.raf = requestAnimationFrame(autoScroll);
}
function endDrag() {
  if (!drag) return;
  cancelAnimationFrame(drag.raf);
  window.removeEventListener('pointermove', moveDrag);
  window.removeEventListener('pointerup', endDrag);
  window.removeEventListener('pointercancel', endDrag);
  document.body.classList.remove('sorting');
  const order = [...$('rows').children].map(r => Number(r.dataset.i));
  drag = null;
  if (order.some((v, k) => v !== k)) { items = order.map(k => items[k]); saveDraft(); msg('Sıra güncellendi. Excel dosyası bu sırayla oluşur.'); }
  renderRows();
}
$('clear').addEventListener('click', () => { if (!items.length) return; items = []; renderRows(); saveDraft(); msg('Liste temizlendi.'); });

// ---- firms
const firmList = () => firmText.split('\n').map(s => s.trim()).filter(Boolean);
function renderFirms() {
  const ul = $('firms'); ul.textContent = '';
  const fl = firmList(), none = !items.length;
  fl.forEach(f => {
    const li = document.createElement('li');
    const s = document.createElement('span'); s.textContent = f;
    const b = document.createElement('button'); b.type = 'button'; b.className = 'ghost small'; b.textContent = 'İndir'; b.disabled = none || !dl;
    b.addEventListener('click', () => downloadOne(f));
    li.append(s, b); ul.appendChild(li);
  });
  $('all').disabled = none || fl.length < 2 || !dl;
  $('all').classList.toggle('hidden', fl.length < 2);
  $('blank').disabled = none || !dl;
}
$('firmTxt').addEventListener('input', () => { firmText = $('firmTxt').value; renderFirms(); saveDraft(); });

// ---- build xlsx from template
function tplBuf() { const s = atob(TPL_B64), b = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i); return b.buffer; }
async function buildFirmFile(list, firm) {
  await lib('exceljs');
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(tplBuf());
  wb.creator = ''; wb.lastModifiedBy = ''; wb.company = ''; wb.manager = '';
  const ws = wb.worksheets[0];
  ws.name = 'TEKLİF';
  const FIRST = 7, LAST = 90;
  const extra = Math.max(0, list.length - (LAST - FIRST + 1));
  if (extra) ws.duplicateRow(LAST, extra, true);
  const last = LAST + extra, total = last + 1;
  const plain = JSON.parse(JSON.stringify(ws.getCell('B8').font || {}));
  for (let r = FIRST; r <= last; r++) {
    const row = ws.getRow(r), it = list[r - FIRST];
    const m = it ? Math.round(it.miktar * 100) / 100 : null;
    row.getCell('B').value = it ? it.ad : null;
    row.getCell('C').value = it ? it.birim : null;
    row.getCell('D').value = m;
    row.getCell('E').value = null;
    row.getCell('F').value = null;
    row.getCell('B').font = plain; row.getCell('C').font = plain; row.getCell('D').font = plain;
    row.getCell('C').alignment = { horizontal: 'center' };
    row.getCell('D').numFmt = m !== null && !Number.isInteger(m) ? '#,##0.00' : '#,##0';
    row.getCell('G').value = { formula: `D${r}*F${r}` };
    row.getCell('G').numFmt = '#,##0.00';
  }
  ws.getCell(`G${total}`).value = { formula: `SUM(G${FIRST}:G${last})` };
  const c5 = ws.getCell('C5');
  c5.value = 'BİRİM'; c5.style = JSON.parse(JSON.stringify(ws.getCell('D5').style));
  ws.getColumn('C').width = 9;
  ws.getCell('F3').value = firm || null;
  ws.getCell('F3').font = { bold: true, size: 12 };
  ws.getCell('F3').alignment = { horizontal: 'center' };
  ws.pageSetup.printArea = `B3:G${total}`;
  ws.pageSetup.fitToPage = true; ws.pageSetup.fitToWidth = 1; ws.pageSetup.fitToHeight = 0;
  return fixXlsx(await wb.xlsx.writeBuffer());
}

// ExcelJS bazı etiketleri Excel'in beklediği sıradan farklı yazıyor; Excel bu yüzden "onarılsın mı" diye soruyor.
// Burada stil ve sayfa ayarı etiketlerini standart sıraya diziyoruz.
const FONT_ORDER = ['b', 'i', 'strike', 'condense', 'extend', 'outline', 'shadow', 'u', 'vertAlign', 'sz', 'color', 'name', 'family', 'charset', 'scheme'];
const SHEETPR_ORDER = ['tabColor', 'outlinePr', 'pageSetUpPr'];
function reorder(inner, order) {
  const parts = inner.match(/<(\w+)\b[^>]*?(?:\/>|>[\s\S]*?<\/\1>)/g) || [];
  const tag = s => s.match(/^<(\w+)/)[1];
  return parts.sort((a, b) => order.indexOf(tag(a)) - order.indexOf(tag(b))).join('');
}
async function fixXlsx(buf) {
  await lib('jszip');
  const zip = await JSZip.loadAsync(buf);
  const st = zip.file('xl/styles.xml');
  if (st) zip.file('xl/styles.xml', (await st.async('string')).replace(/<font>([\s\S]*?)<\/font>/g, (m, inner) => '<font>' + reorder(inner, FONT_ORDER) + '</font>'));
  for (const name of Object.keys(zip.files).filter(n => /^xl\/worksheets\/sheet\d+\.xml$/.test(n))) {
    const s = await zip.file(name).async('string');
    zip.file(name, s.replace(/<sheetPr([^>]*)>([\s\S]*?)<\/sheetPr>/, (m, attrs, inner) => '<sheetPr' + attrs + '>' + reorder(inner, SHEETPR_ORDER) + '</sheetPr>'));
  }
  return zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' });
}
const today = () => { const d = new Date(); return [d.getDate(), d.getMonth() + 1, d.getFullYear()].map(n => String(n).padStart(2, '0')).join('.'); };
const safe = s => s.replace(/[\\/:*?"<>|]/g, '-').trim();
const fname = f => (f ? `Fiyat Teklif - ${safe(f)} - ` : 'Fiyat Teklif - ') + today() + '.xlsx';

async function save(filename, data) {
  const blob = data instanceof Blob ? data : new Blob([data], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a'); a.href = url; a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
  msg(filename + ' indirildi.');
}
async function downloadOne(f) {
  if (!items.length) return;
  msg('Hazırlanıyor…');
  try { await save(fname(f), new Uint8Array(await buildFirmFile(items, f))); }
  catch (e) { msg('Dosya hazırlanamadı: ' + e.message, true); }
}
$('blank').addEventListener('click', () => downloadOne(''));
$('all').addEventListener('click', async () => {
  const fl = firmList(); if (!items.length || fl.length < 2) return;
  msg('Hazırlanıyor…');
  try {
    await lib('jszip');
    const zip = new JSZip();
    for (const f of fl) zip.file(fname(f), await buildFirmFile(items, f));
    const blob = await zip.generateAsync({ type: 'blob' });
    await save(`Fiyat Teklifleri - ${today()}.zip`, blob);
  } catch (e) { msg('Dosyalar hazırlanamadı: ' + e.message, true); }
});

// ---- upload UI
$('drop').addEventListener('click', () => $('file').click());
$('drop').addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); $('file').click(); } });
$('change').addEventListener('click', () => $('file').click());
$('file').addEventListener('change', () => { const f = $('file').files[0]; if (f) readFile(f); $('file').value = ''; });
$('drop').addEventListener('dragover', e => { e.preventDefault(); $('drop').classList.add('over'); });
$('drop').addEventListener('dragleave', () => $('drop').classList.remove('over'));
$('drop').addEventListener('drop', e => { e.preventDefault(); $('drop').classList.remove('over'); const f = e.dataTransfer.files[0]; if (f) readFile(f); });

function restore(d) {
  if (d && Array.isArray(d.items)) { items = d.items.map(x => ({ ...x })); firmText = d.firmText || ''; $('firmTxt').value = firmText; }
}

// ---- boot
loadTuk();
restore(store.get('taslak'));
renderRows();
showData();
window.addEventListener('beforeunload', () => store.set('taslak', { items, firmText }));
}

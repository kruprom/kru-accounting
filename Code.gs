/*************************************************************
 * บัญชีเพจครูพร้อมสอน — ฝั่งเซิร์ฟเวอร์ / API  (Code.gs)  v2.0
 * ฐานข้อมูล: Google Sheets  |  รูปสลิป: Google Drive
 *************************************************************/

const SHEET_TX       = 'Transactions';
const SHEET_SETTINGS = 'Settings';
const SHEET_KV       = 'KV';
const IMG_FOLDER     = 'บัญชีเพจครูพร้อมสอน_รูปภาพ';

// รหัสลับของ API — กรอกรหัสนี้ในแอปครั้งแรกครั้งเดียว (ไม่ฝังในไฟล์บน GitHub แล้ว)
// ไฟล์นี้อยู่ใน Apps Script ของหยุยเท่านั้น คนอื่นมองไม่เห็น อย่าแชร์รหัสนี้
const API_TOKEN = 'KPS-irZhGVEvoXdE1_KGEU1tuF-i';

// หมวดหมู่รายรับ/รายจ่ายตั้งต้น (ใช้ตอนสร้างชีตครั้งแรก และตอนกด "อัปเดตหมวดหมู่รายรับ")
const INCOME_CATS  = ['ขายแผน', 'ขายเกม', 'ขายระบบงาน', 'อื่นๆ'];
const EXPENSE_CATS = ['ค่า Ads โฆษณา', 'ค่า Meta Verify', 'ค่าจ้างผู้ช่วย', 'ค่าซอฟต์แวร์/เครื่องมือ',
                      'อุปกรณ์/เฟอร์นิเจอร์', 'ค่าอินเทอร์เน็ต', 'อื่นๆ'];

// หมวดรายรับเดิม → หมวดใหม่ (ใช้ย้ายข้อมูลเก่า)
const INCOME_MAP = {
  'ขายแผนการสอน':      'ขายแผน',
  'ขายกลุ่ม VIP':       'ขายแผน',
  'ขายแผน+VIP (รวม)':  'ขายแผน',
  'ขายระบบโรงเรียน':   'ขายระบบงาน'
};

/* ============================================================
 *  API สำหรับแอป PWA
 * ============================================================ */
function doGet(e)  { return api_(e); }
function doPost(e) { return api_(e); }

function api_(e) {
  const out = ContentService.createTextOutput().setMimeType(ContentService.MimeType.JSON);
  const send = obj => out.setContent(JSON.stringify(obj));
  try {
    const p = (e && e.parameter) ? e.parameter : {};
    let body = {};
    if (e && e.postData && e.postData.contents) {
      try { body = JSON.parse(e.postData.contents); } catch (_) {}
    }
    const action = body.action || p.action || '';
    const token  = body.token  || p.token  || '';

    if (action === 'ping') return send({ ok: true, data: 'pong', version: '2.0' });
    if (token !== API_TOKEN) return send({ ok: false, error: 'token ไม่ถูกต้อง', code: 'AUTH' });

    setup_();
    const WRITE = ['add', 'update', 'delete', 'addSetting', 'deleteSetting', 'import', 'kvSet'];
    const lock = LockService.getScriptLock();
    if (WRITE.indexOf(action) >= 0) lock.waitLock(20000);
    try {
      let data;
      switch (action) {
        case 'getAll':          data = { config: getConfig(), tx: getTransactions_() }; break;
        case 'getConfig':       data = getConfig(); break;
        case 'getTransactions': data = getTransactions_(); break;
        case 'getImageData':    data = getImageData(body.fileId || p.fileId); break;
        case 'add':             data = addTransaction(body.payload || {}); break;
        case 'update':          data = updateTransaction(body.payload || {}); break;
        case 'delete':          data = deleteTransaction(body.id || p.id); break;
        case 'addSetting':      data = addSetting(body.type, body.value); break;
        case 'deleteSetting':   data = deleteSetting(body.type, body.value); break;
        case 'import':          data = importRows(body.rows || []); break;
        case 'kvGet':           data = kvGet(body.key || p.key); break;
        case 'kvSet':           data = kvSet(body.key, body.value); break;
        case 'exportUrl':       data = getExportUrl(); break;
        default: return send({ ok: false, error: 'ไม่รู้จัก action: ' + action });
      }
      return send({ ok: true, data: data });
    } finally {
      try { lock.releaseLock(); } catch (_) {}
    }
  } catch (err) {
    return send({ ok: false, error: String(err && err.message || err) });
  }
}

/* ============================================================
 *  สร้างชีตอัตโนมัติ
 * ============================================================ */
function setup_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();

  let tx = ss.getSheetByName(SHEET_TX);
  if (!tx) {
    tx = ss.insertSheet(SHEET_TX);
    tx.appendRow(['ID', 'วันที่', 'ประเภท', 'หมวดหมู่', 'จำนวนเงิน',
                  'บัญชี', 'คนทำ', 'หมายเหตุ', 'รูปภาพ(FileId)', 'บันทึกเมื่อ']);
    tx.setFrozenRows(1);
  }

  let st = ss.getSheetByName(SHEET_SETTINGS);
  if (!st) {
    st = ss.insertSheet(SHEET_SETTINGS);
    st.appendRow(['ชนิด', 'รายการ']);
    const def = []
      .concat(INCOME_CATS.map(v => ['catIncome', v]))
      .concat(EXPENSE_CATS.map(v => ['catExpense', v]))
      .concat([['account', 'ธ.กรุงเทพ'], ['account', 'K-Shop'], ['account', 'SCB'],
               ['person', 'หยุย'], ['person', 'น้อง']]);
    st.getRange(2, 1, def.length, 2).setValues(def);
    st.setFrozenRows(1);
  }

  let kv = ss.getSheetByName(SHEET_KV);
  if (!kv) {
    kv = ss.insertSheet(SHEET_KV);
    kv.appendRow(['key', 'value']);
    kv.setFrozenRows(1);
  }
  return { ss, tx, st, kv };
}

/* ============================================================
 *  ข้อมูล
 * ============================================================ */
function getConfig() {
  const { st } = setup_();
  const rows = st.getDataRange().getValues().slice(1);
  const cfg = { catIncome: [], catExpense: [], account: [], person: [] };
  rows.forEach(r => {
    const type = String(r[0]).trim(), val = String(r[1]).trim();
    if (cfg[type] && val && cfg[type].indexOf(val) < 0) cfg[type].push(val);
  });
  return cfg;
}

function getTransactions_() {
  const { tx } = setup_();
  const values = tx.getDataRange().getValues().slice(1);
  const list = values.map(r => ({
    id: String(r[0] || ''), date: formatDate_(r[1]), type: String(r[2] || ''),
    category: String(r[3] || ''), amount: Number(r[4]) || 0, account: String(r[5] || ''),
    person: String(r[6] || ''), note: String(r[7] || ''), fileId: String(r[8] || '')
  })).filter(o => o.id && o.date);
  list.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
  return list;
}
// เผื่อสคริปต์อื่นเรียกใช้ชื่อเดิม
function getTransactions() { return JSON.stringify(getTransactions_()); }

function addTransaction(p) {
  const { tx } = setup_();
  const id = 'TX' + Date.now() + Math.floor(Math.random() * 1000);
  const fileId = (p.image && p.image.base64) ? saveImage_(p.image, p) : '';
  tx.appendRow([id, p.date, p.type, p.category, Number(p.amount) || 0,
                p.account || '', p.person || '', p.note || '', fileId, new Date()]);
  return { ok: true, id: id, fileId: fileId };
}

function updateTransaction(p) {
  const { tx } = setup_();
  const data = tx.getDataRange().getValues();
  for (let i = 1; i < data.length; i++) {
    if (String(data[i][0]) === String(p.id)) {
      let fileId = data[i][8] || '';
      if (p.image && p.image.base64) fileId = saveImage_(p.image, p);
      else if (p.removeImage) fileId = '';
      tx.getRange(i + 1, 2, 1, 8).setValues([[
        p.date, p.type, p.category, Number(p.amount) || 0,
        p.account || '', p.person || '', p.note || '', fileId
      ]]);
      return { ok: true, fileId: fileId };
    }
  }
  throw new Error('ไม่พบรายการที่จะแก้ไข');
}

function deleteTransaction(id) {
  const { tx } = setup_();
  const data = tx.getDataRange().getValues();
  for (let i = 1; i < data.length; i++) {
    if (String(data[i][0]) === String(id)) { tx.deleteRow(i + 1); return { ok: true }; }
  }
  throw new Error('ไม่พบรายการที่จะลบ');
}

function addSetting(type, value) {
  const { st } = setup_();
  const v = String(value || '').trim();
  if (v && getConfig()[type] && getConfig()[type].indexOf(v) < 0) st.appendRow([type, v]);
  return getConfig();
}
function deleteSetting(type, value) {
  const { st } = setup_();
  const data = st.getDataRange().getValues();
  for (let i = data.length - 1; i >= 1; i--) {
    if (data[i][0] === type && String(data[i][1]).trim() === String(value).trim()) st.deleteRow(i + 1);
  }
  return getConfig();
}

/* ---------- รูปภาพ (เก็บใน Drive แบบส่วนตัว) ---------- */
function saveImage_(image, p) {
  const bytes = Utilities.base64Decode(image.base64);
  const name  = (p.type || 'img') + '_' + (p.date || '') + '_' + Date.now() + '.' + (image.ext || 'jpg');
  const blob  = Utilities.newBlob(bytes, image.mimeType || 'image/jpeg', name);
  return getFolder_().createFile(blob).getId();
}
function getImageData(fileId) {
  if (!fileId) return '';
  const blob = DriveApp.getFileById(fileId).getBlob();
  return 'data:' + blob.getContentType() + ';base64,' + Utilities.base64Encode(blob.getBytes());
}
function getFolder_() {
  const it = DriveApp.getFoldersByName(IMG_FOLDER);
  return it.hasNext() ? it.next() : DriveApp.createFolder(IMG_FOLDER);
}

/* ---------- เก็บค่า key-value (ค่าลดหย่อนรายคน ฯลฯ) ---------- */
function kvGet(key) {
  const { kv } = setup_();
  const d = kv.getDataRange().getValues();
  for (let i = 1; i < d.length; i++) if (String(d[i][0]) === String(key)) return String(d[i][1] || '');
  return '';
}
function kvSet(key, value) {
  const { kv } = setup_();
  const d = kv.getDataRange().getValues();
  for (let i = 1; i < d.length; i++) {
    if (String(d[i][0]) === String(key)) { kv.getRange(i + 1, 2).setValue(value); return true; }
  }
  kv.appendRow([key, value]);
  return true;
}

function getExportUrl() {
  return 'https://docs.google.com/spreadsheets/d/' +
         SpreadsheetApp.getActiveSpreadsheet().getId() + '/export?format=xlsx';
}

function formatDate_(d) {
  if (d instanceof Date) return Utilities.formatDate(d, Session.getScriptTimeZone(), 'yyyy-MM-dd');
  return String(d || '').trim();
}

/* ---------- นำเข้าหลายรายการ (ข้าม ID ซ้ำ แล้วเรียงตามวันที่) ---------- */
function importRows(rows) {
  const { tx } = setup_();
  const existing = {};
  const data = tx.getDataRange().getValues();
  for (let i = 1; i < data.length; i++) if (data[i][0]) existing[data[i][0]] = true;
  const out = []; let skipped = 0;
  (rows || []).forEach((r, i) => {
    const amt = Number(r.amount) || 0;
    if (!r.date || !r.type || !amt) return;
    const id = r.id || ('IMP' + Date.now() + '_' + i);
    if (existing[id]) { skipped++; return; }
    existing[id] = true;
    out.push([id, r.date, r.type, r.category || '', amt, r.account || '',
              r.person || '', r.note || '', r.fileId || '', new Date()]);
  });
  if (out.length) {
    tx.getRange(tx.getLastRow() + 1, 1, out.length, 10).setValues(out);
    sortTransactions_();
  }
  return 'นำเข้า ' + out.length + ' รายการ' + (skipped ? ' (ข้ามรายการซ้ำ ' + skipped + ')' : '');
}

function sortTransactions_() {
  const { tx } = setup_();
  if (tx.getLastRow() < 3) return;
  const rng = tx.getRange(2, 1, tx.getLastRow() - 1, 10);
  const all = rng.getValues();
  all.forEach(r => { if (r[1] instanceof Date) r[1] = formatDate_(r[1]); });
  all.sort((a, b) => String(a[1]) < String(b[1]) ? -1 : String(a[1]) > String(b[1]) ? 1 : 0);
  rng.setValues(all);
}

/* ============================================================
 *  ย้ายหมวดรายรับเดิม → หมวดใหม่ (กดครั้งเดียวจากเมนู)
 * ============================================================ */
function migrateIncomeCategories() {
  const ui = SpreadsheetApp.getUi();
  const ans = ui.alert('อัปเดตหมวดหมู่รายรับ',
    'จะเปลี่ยนหมวดรายรับเป็น: ' + INCOME_CATS.join(', ') + '\n\n' +
    '• ขายแผนการสอน / ขายกลุ่ม VIP / ขายแผน+VIP (รวม) → ขายแผน\n' +
    '• ขายระบบโรงเรียน → ขายระบบงาน\n\n' +
    'รายการที่ย้ายจากหมวด VIP จะมีหมายเหตุ "(เดิม: ...)" ต่อท้ายไว้ให้ตรวจย้อนหลังได้\nดำเนินการต่อไหม?',
    ui.ButtonSet.YES_NO);
  if (ans !== ui.Button.YES) return;

  const { tx, st } = setup_();
  // 1) ย้ายหมวดในรายการเดิม
  let moved = 0;
  if (tx.getLastRow() >= 2) {
    const rng = tx.getRange(2, 1, tx.getLastRow() - 1, 10);
    const v = rng.getValues();
    v.forEach(r => {
      const cat = String(r[3]).trim();
      if (r[2] === 'รับ' && INCOME_MAP[cat]) {
        if (cat.indexOf('VIP') >= 0) r[7] = (String(r[7] || '') + ' (เดิม: ' + cat + ')').trim();
        r[3] = INCOME_MAP[cat];
        moved++;
      }
    });
    rng.setValues(v);
  }
  // 2) แทนที่รายการหมวดรายรับในชีต Settings
  const data = st.getDataRange().getValues();
  for (let i = data.length - 1; i >= 1; i--) if (data[i][0] === 'catIncome') st.deleteRow(i + 1);
  INCOME_CATS.forEach(c => st.appendRow(['catIncome', c]));

  ui.alert('เรียบร้อย ✓', 'ย้ายหมวดรายการเดิม ' + moved + ' รายการ\nหมวดรายรับตอนนี้: ' +
           INCOME_CATS.join(', ') + '\n\nเปิดแอปแล้วกด 🔄 เพื่อโหลดข้อมูลใหม่', ui.ButtonSet.OK);
}

/* ============================================================
 *  เมนู "ครูพร้อมสอน" บน Google Sheet
 * ============================================================ */
function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('🎓 ครูพร้อมสอน')
    .addItem('📊 สรุปด่วนปีนี้', 'quickSummary')
    .addSeparator()
    .addItem('📥 นำเข้าบัญชี (จาก Excel)', 'importMenu')
    .addItem('📤 ส่งออกเป็น Excel', 'exportExcel')
    .addSeparator()
    .addItem('🏷️ อัปเดตหมวดหมู่รายรับ', 'migrateIncomeCategories')
    .addItem('ℹ️ วิธีใช้งาน', 'showHelp')
    .addToUi();
}

function quickSummary() {
  const list = getTransactions_();
  const y = String(new Date().getFullYear());
  let inc = 0, exp = 0;
  list.forEach(t => {
    if (t.date.slice(0, 4) !== y) return;
    if (t.type === 'รับ') inc += t.amount;
    if (t.type === 'จ่าย') exp += t.amount;
  });
  const f = n => n.toLocaleString('th-TH', { maximumFractionDigits: 2 });
  SpreadsheetApp.getUi().alert('สรุปปี ' + (+y + 543) + '\n\nรายรับ: ' + f(inc) + ' บาท\nรายจ่าย: ' +
                               f(exp) + ' บาท\nกำไร: ' + f(inc - exp) + ' บาท');
}

function showHelp() {
  SpreadsheetApp.getUi().alert(
    'ครูพร้อมสอน — บัญชีเพจ v2.0\n\n' +
    '• ใช้งานผ่านแอปบนมือถือ (ติดตั้งจากลิงก์ GitHub Pages)\n' +
    '• ข้อมูลทั้งหมดเก็บในแท็บ Transactions\n' +
    '• หมวดหมู่/บัญชี/คน แก้ได้ในแอป (⚙️) หรือแท็บ Settings\n' +
    '• นำเข้าข้อมูลเก่า: เมนู "นำเข้าบัญชี" แล้วเลือกไฟล์ Excel');
}

function importMenu() {
  const html = HtmlService.createHtmlOutput(`
<div style="font-family:sans-serif;padding:18px;font-size:14px;line-height:1.6">
  <b style="font-size:15px">เลือกไฟล์ Excel เพื่อนำเข้าอัตโนมัติ</b>
  <p style="color:#666;margin:8px 0">รองรับไฟล์รูปแบบของแอป (คอลัมน์ A–J เช่นไฟล์ที่ส่งออกจากแอป)</p>
  <div style="text-align:center;margin:18px 0">
    <input type="file" id="file" accept=".xlsx,.xls,.csv" style="display:none" onchange="handle()">
    <button onclick="document.getElementById('file').click()"
      style="background:#FFDD3C;border:3px solid #1E1B16;border-radius:12px;padding:12px 20px;font-weight:700;cursor:pointer;box-shadow:3px 3px 0 #1E1B16">📁 เลือกไฟล์ Excel</button>
    <div id="fname" style="margin-top:10px;color:#333"></div>
    <div id="msg" style="margin-top:12px;font-weight:700"></div>
  </div>
</div>
<script src="https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js"></script>
<script>
function pad(n){return String(n).padStart(2,'0');}
function d2s(v){
  if(v instanceof Date) return v.getFullYear()+'-'+pad(v.getMonth()+1)+'-'+pad(v.getDate());
  v=String(v).trim(); return /^\\d{4}-\\d{2}-\\d{2}/.test(v)?v.slice(0,10):v;
}
function handle(){
  var f=document.getElementById('file').files[0]; if(!f) return;
  document.getElementById('fname').innerText='ไฟล์: '+f.name;
  var msg=document.getElementById('msg'); msg.style.color='#0a7'; msg.innerText='กำลังอ่านไฟล์...';
  var rd=new FileReader();
  rd.onload=function(e){
    try{
      var wb=XLSX.read(new Uint8Array(e.target.result),{type:'array',cellDates:true});
      var aoa=XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]],{header:1,defval:''});
      var rows=[], start=(aoa.length&&String(aoa[0][1]).indexOf('วันที่')>=0)?1:0;
      for(var i=start;i<aoa.length;i++){
        var r=aoa[i]; if(!r) continue;
        var amt=parseFloat(String(r[4]).replace(/,/g,''))||0;
        if(!r[1]||!r[2]||!amt) continue;
        rows.push({id:String(r[0]||''),date:d2s(r[1]),type:String(r[2]).trim(),category:String(r[3]||''),
          amount:amt,account:String(r[5]||''),person:String(r[6]||''),note:String(r[7]||''),fileId:String(r[8]||'')});
      }
      if(!rows.length){ msg.style.color='#d6256b'; msg.innerText='ไม่พบข้อมูลที่นำเข้าได้'; return; }
      msg.innerText='กำลังนำเข้า '+rows.length+' รายการ...';
      google.script.run
        .withSuccessHandler(function(res){ msg.style.color='#0a7'; msg.innerText='✓ '+res; })
        .withFailureHandler(function(err){ msg.style.color='#d6256b'; msg.innerText='ผิดพลาด: '+err.message; })
        .importRows(rows);
    }catch(err){ msg.style.color='#d6256b'; msg.innerText='อ่านไฟล์ไม่ได้: '+err.message; }
  };
  rd.readAsArrayBuffer(f);
}
</script>`).setWidth(440).setHeight(320);
  SpreadsheetApp.getUi().showModalDialog(html, '📥 นำเข้าบัญชี');
}

function exportExcel() {
  const html = HtmlService.createHtmlOutput(
    '<div style="font-family:sans-serif;text-align:center;padding:18px">' +
    '<p style="font-size:14px">ดาวน์โหลดข้อมูลทั้งหมดเป็นไฟล์ Excel</p>' +
    '<a href="' + getExportUrl() + '" target="_blank" style="display:inline-block;background:#62C7FF;color:#1E1B16;' +
    'text-decoration:none;font-weight:700;padding:12px 22px;border:3px solid #1E1B16;border-radius:14px;' +
    'box-shadow:4px 4px 0 #1E1B16">📤 ดาวน์โหลด .xlsx</a></div>'
  ).setWidth(340).setHeight(160);
  SpreadsheetApp.getUi().showModalDialog(html, '📤 ส่งออก Excel');
}

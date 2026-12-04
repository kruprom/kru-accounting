/**
 * ════════════════════════════════════════════════════════════════
 *  MoneyFlow v2 — ครูพร้อมสอน Edition
 *  🌐 GitHub Pages Version (Backend Only)
 *
 *  Frontend อยู่ที่ GitHub Pages — ติดต่อผ่าน fetch() API
 *  Backend นี้รับคำขอด้วย doPost() + รองรับ CORS
 *
 *  ใช้โครงสร้าง Sheets เดิม:
 *    - Settings  (catIncome/catExpense/account/person)
 *    - Transactions (10 คอลัมน์ตามเดิม)
 *    - KV (ค่าลดหย่อนภาษี per person)
 *    - Recurring (สร้างใหม่สำหรับรายการประจำ)
 * ════════════════════════════════════════════════════════════════
 */

// ════════════════════════════════════════════════════════════════
//  ตั้งค่า Sheet ID
// ════════════════════════════════════════════════════════════════
const SHEET_ID = '1-22g3A5IcJJqq_law5XFYJMgZEZ-NI_FGi6gCHv8NvY';

const SHEET_NAMES = {
  SETTINGS: 'Settings',
  TRANSACTIONS: 'Transactions',
  KV: 'KV',
  RECURRING: 'Recurring'
};

const RECEIPT_FOLDER_NAME = 'MoneyFlow_Receipts';

// คอลัมน์ Transactions (เดิม)
const COL = {
  ID: 1,          // A
  DATE: 2,        // B
  TYPE: 3,        // C (รับ/จ่าย)
  CATEGORY: 4,    // D
  AMOUNT: 5,      // E
  ACCOUNT: 6,     // F
  PERSON: 7,      // G
  NOTE: 8,        // H
  RECEIPT: 9,     // I
  CREATED: 10     // J
};

function getSS() {
  return SpreadsheetApp.openById(SHEET_ID);
}

// ════════════════════════════════════════════════════════════════
//  WEB APP — API Endpoint (รับคำขอจาก GitHub Pages)
// ════════════════════════════════════════════════════════════════

/**
 * GET Request — ทดสอบว่า API ทำงาน + รับ action ผ่าน query string
 * ใช้จาก browser: https://script.google.com/.../exec?action=ping
 */
function doGet(e) {
  const params = (e && e.parameter) || {};
  const action = params.action || 'ping';

  if (action === 'ping') {
    return jsonResponse({
      ok: true,
      data: {
        service: 'MoneyFlow v2 API',
        status: 'online',
        time: new Date().toISOString(),
        message: '✅ API พร้อมใช้งาน'
      }
    });
  }

  // GET-based request (รับ action ผ่าน URL)
  try {
    // แปลง params → args
    let args = {};
    if (params.args) {
      try { args = JSON.parse(params.args); } catch (e) { args = {}; }
    } else {
      args = Object.assign({}, params);
      delete args.action;
    }
    const result = apiCall(action, args);
    return jsonResponse(result);
  } catch (err) {
    return jsonResponse({ ok: false, error: err.message });
  }
}

/**
 * POST Request — API calls จาก Frontend (ใช้ text/plain เพื่อเลี่ยง CORS preflight)
 */
function doPost(e) {
  try {
    let body = {};
    if (e.postData && e.postData.contents) {
      body = JSON.parse(e.postData.contents);
    }
    const action = body.action;
    const args = body.args || {};
    if (!action) {
      return jsonResponse({ ok: false, error: 'ไม่พบ action' });
    }
    const result = apiCall(action, args);
    return jsonResponse(result);
  } catch (err) {
    return jsonResponse({ ok: false, error: err.message, stack: err.stack });
  }
}

/**
 * JSON Response Helper — รองรับ CORS (Apps Script Web App เปิด CORS ให้อัตโนมัติเมื่อ deploy เป็น "Anyone")
 */
function jsonResponse(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

// ════════════════════════════════════════════════════════════════
//  SETUP — ตรวจสอบ/สร้าง sheet ที่ขาด (ไม่ลบข้อมูลเดิม!)
// ════════════════════════════════════════════════════════════════

function setupDatabase() {
  const ss = getSS();
  const existingSheets = ss.getSheets().map(s => s.getName());
  const msg = [];

  // ตรวจ Settings
  if (existingSheets.indexOf(SHEET_NAMES.SETTINGS) < 0) {
    const sh = ss.insertSheet(SHEET_NAMES.SETTINGS);
    sh.getRange(1, 1, 1, 2).setValues([['ชนิด', 'รายการ']]).setFontWeight('bold').setBackground('#87a96b').setFontColor('#ffffff');
    // เติมข้อมูลเริ่มต้นถ้าว่าง
    const defaults = [
      ['catIncome', 'ขายแผนการสอน'],
      ['catExpense', 'ค่า Ads โฆษณา'],
      ['catExpense', 'ค่าซอฟต์แวร์/เครื่องมือ'],
      ['catExpense', 'ค่าอินเทอร์เน็ต'],
      ['person', 'YUI']
    ];
    sh.getRange(2, 1, defaults.length, 2).setValues(defaults);
    msg.push('✅ สร้างชีท Settings');
  } else {
    msg.push('✓ ชีท Settings มีอยู่แล้ว');
  }

  // ตรวจ Transactions
  if (existingSheets.indexOf(SHEET_NAMES.TRANSACTIONS) < 0) {
    const sh = ss.insertSheet(SHEET_NAMES.TRANSACTIONS);
    sh.getRange(1, 1, 1, 10).setValues([[
      'ID', 'วันที่', 'ประเภท', 'หมวดหมู่', 'จำนวนเงิน', 'บัญชี', 'คนทำ', 'หมายเหตุ', 'รูปภาพ(FileId)', 'บันทึกเมื่อ'
    ]]).setFontWeight('bold').setBackground('#87a96b').setFontColor('#ffffff');
    sh.setFrozenRows(1);
    msg.push('✅ สร้างชีท Transactions');
  } else {
    msg.push('✓ ชีท Transactions มีอยู่แล้ว');
  }

  // ตรวจ KV
  if (existingSheets.indexOf(SHEET_NAMES.KV) < 0) {
    const sh = ss.insertSheet(SHEET_NAMES.KV);
    sh.getRange(1, 1, 1, 2).setValues([['key', 'value']]).setFontWeight('bold').setBackground('#87a96b').setFontColor('#ffffff');
    const defaults = [
      ['deduct:YUI', '{"personal":60000,"social":0,"insure":0,"fund":0,"donate":0,"other":0}'],
      ['deduct:PinK', '{"personal":60000,"social":0,"insure":0,"fund":0,"donate":0,"other":0}'],
      ['deduct:PAT', '{"personal":60000,"social":0,"insure":0,"fund":0,"donate":0,"other":0}']
    ];
    sh.getRange(2, 1, defaults.length, 2).setValues(defaults);
    msg.push('✅ สร้างชีท KV + ค่าลดหย่อนเริ่มต้น');
  } else {
    msg.push('✓ ชีท KV มีอยู่แล้ว');
  }

  // สร้าง Recurring ใหม่ (ถ้ายังไม่มี)
  if (existingSheets.indexOf(SHEET_NAMES.RECURRING) < 0) {
    const sh = ss.insertSheet(SHEET_NAMES.RECURRING);
    sh.getRange(1, 1, 1, 10).setValues([[
      'ID', 'ชื่อ', 'ประเภท', 'หมวดหมู่', 'จำนวนเงิน', 'บัญชี', 'คนทำ', 'วันที่ของเดือน', 'เปิดใช้งาน', 'รันล่าสุด'
    ]]).setFontWeight('bold').setBackground('#87a96b').setFontColor('#ffffff');
    sh.setFrozenRows(1);
    msg.push('✅ สร้างชีท Recurring (ใหม่)');
  } else {
    msg.push('✓ ชีท Recurring มีอยู่แล้ว');
  }

  // ตั้ง Trigger
  const triggers = ScriptApp.getProjectTriggers();
  let hasTrigger = false;
  triggers.forEach(t => {
    if (t.getHandlerFunction() === 'runRecurringNow') hasTrigger = true;
  });
  if (!hasTrigger) {
    ScriptApp.newTrigger('runRecurringNow').timeBased().everyDays(1).atHour(8).create();
    msg.push('✅ ตั้ง Trigger รันรายการประจำทุกวัน 8:00');
  } else {
    msg.push('✓ Trigger มีอยู่แล้ว');
  }

  const finalMsg = '━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n✨ MoneyFlow v2 พร้อมใช้งาน!\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n\n' + msg.join('\n') + '\n\n👉 ขั้นต่อไป: Deploy เป็น Web App';

  try {
    SpreadsheetApp.getUi().alert(finalMsg);
  } catch (e) {
    Logger.log(finalMsg);
  }
  return { message: finalMsg, details: msg };
}

// ════════════════════════════════════════════════════════════════
//  API ROUTER
// ════════════════════════════════════════════════════════════════

function apiCall(action, params) {
  params = params || {};
  try {
    let result;
    switch (action) {
      // Init
      case 'init':              result = initData(); break;

      // Transactions
      case 'getTransactions':   result = getTransactions(params); break;
      case 'addTransaction':    result = addTransaction(params); break;
      case 'updateTransaction': result = updateTransaction(params); break;
      case 'deleteTransaction': result = deleteTransaction(params); break;

      // Settings (categories, accounts, persons)
      case 'getSettings':       result = getSettings(); break;
      case 'addSetting':        result = addSetting(params); break;
      case 'updateSetting':     result = updateSetting(params); break;
      case 'deleteSetting':     result = deleteSetting(params); break;

      // Recurring
      case 'getRecurring':      result = getRecurring(); break;
      case 'addRecurring':      result = addRecurring(params); break;
      case 'updateRecurring':   result = updateRecurring(params); break;
      case 'deleteRecurring':   result = deleteRecurring(params); break;
      case 'runRecurring':      result = runRecurringNow(); break;

      // Dashboard & Stats
      case 'getDashboard':      result = getDashboard(params); break;
      case 'getStats':          result = getStats(params); break;

      // Tax
      case 'getTax':            result = getTax(params); break;
      case 'getDeductions':     result = getDeductions(); break;
      case 'updateDeductions':  result = updateDeductions(params); break;

      // Import/Export
      case 'exportAll':         result = exportAll(); break;
      case 'importTransactions': result = importTransactions(params); break;

      // Receipt
      case 'uploadReceipt':     result = uploadReceipt(params); break;

      default:
        throw new Error('ไม่พบ action: ' + action);
    }
    return { ok: true, data: result };
  } catch (err) {
    return { ok: false, error: err.message };
  }
}

// ════════════════════════════════════════════════════════════════
//  INIT DATA
// ════════════════════════════════════════════════════════════════

function initData() {
  const allTxs = getTransactions({});
  return {
    settings: getSettings(),
    recentTransactions: allTxs.slice(0, 200),  // ส่ง 200 รายการล่าสุด
    totalTransactionCount: allTxs.length,       // รู้ว่ามีทั้งหมดกี่รายการ
    recurring: getRecurring(),
    dashboard: getDashboard({}),
    deductions: getDeductions()
  };
}

// ════════════════════════════════════════════════════════════════
//  SETTINGS (Categories + Accounts + Persons)
// ════════════════════════════════════════════════════════════════

function getSettings() {
  const sh = getSS().getSheetByName(SHEET_NAMES.SETTINGS);
  if (!sh) throw new Error('ไม่พบชีท Settings — กรุณารัน setupDatabase');

  const data = sh.getDataRange().getValues();
  if (data.length <= 1) return { catIncome: [], catExpense: [], accounts: [], persons: [] };

  const result = { catIncome: [], catExpense: [], accounts: [], persons: [] };
  for (let i = 1; i < data.length; i++) {
    const kind = String(data[i][0] || '').trim();
    const value = String(data[i][1] || '').trim();
    if (!value) continue;

    if (kind === 'catIncome') result.catIncome.push(value);
    else if (kind === 'catExpense') result.catExpense.push(value);
    else if (kind === 'account') result.accounts.push(value);
    else if (kind === 'person') result.persons.push(value);
  }

  // dedupe
  Object.keys(result).forEach(k => {
    result[k] = Array.from(new Set(result[k]));
  });

  return result;
}

function addSetting(p) {
  const sh = getSS().getSheetByName(SHEET_NAMES.SETTINGS);
  if (!sh) throw new Error('ไม่พบชีท Settings');
  if (!p.kind || !p.value) throw new Error('กรุณาระบุ kind และ value');
  sh.appendRow([p.kind, p.value]);
  return { message: 'เพิ่มสำเร็จ' };
}

function updateSetting(p) {
  const sh = getSS().getSheetByName(SHEET_NAMES.SETTINGS);
  const data = sh.getDataRange().getValues();
  for (let i = 1; i < data.length; i++) {
    if (data[i][0] === p.kind && data[i][1] === p.oldValue) {
      sh.getRange(i + 1, 2).setValue(p.newValue);
      return { message: 'แก้ไขสำเร็จ' };
    }
  }
  throw new Error('ไม่พบรายการ');
}

function deleteSetting(p) {
  const sh = getSS().getSheetByName(SHEET_NAMES.SETTINGS);
  const data = sh.getDataRange().getValues();
  for (let i = 1; i < data.length; i++) {
    if (data[i][0] === p.kind && data[i][1] === p.value) {
      sh.deleteRow(i + 1);
      return { message: 'ลบสำเร็จ' };
    }
  }
  throw new Error('ไม่พบรายการ');
}

// ════════════════════════════════════════════════════════════════
//  TRANSACTIONS
// ════════════════════════════════════════════════════════════════

function getTransactions(params) {
  params = params || {};
  const sh = getSS().getSheetByName(SHEET_NAMES.TRANSACTIONS);
  if (!sh) throw new Error('ไม่พบชีท Transactions');

  const lastRow = sh.getLastRow();
  const lastCol = Math.max(sh.getLastColumn(), 10);
  if (lastRow <= 1) return [];

  // อ่าน range ตามจำนวนแถวจริงที่มีข้อมูล
  const data = sh.getRange(2, 1, lastRow - 1, lastCol).getValues();

  const rows = [];
  for (let i = 0; i < data.length; i++) {
    const r = data[i];
    const id = r[COL.ID - 1];
    if (!id || String(id).trim() === '') continue;

    const dateVal = r[COL.DATE - 1];
    const dateStr = dateVal instanceof Date ? formatDate(dateVal) : String(dateVal || '');

    // normalize type — รับ/จ่าย เท่านั้น (รองรับทั้ง value เก่าและใหม่)
    let typeVal = String(r[COL.TYPE - 1] || '').trim();
    if (typeVal === 'income' || typeVal.indexOf('รับ') >= 0) typeVal = 'รับ';
    else if (typeVal === 'expense' || typeVal.indexOf('จ่าย') >= 0) typeVal = 'จ่าย';

    rows.push({
      id: String(id),
      date: dateStr,
      type: typeVal,
      category: String(r[COL.CATEGORY - 1] || ''),
      amount: Number(r[COL.AMOUNT - 1]) || 0,
      account: String(r[COL.ACCOUNT - 1] || ''),
      person: String(r[COL.PERSON - 1] || ''),
      note: String(r[COL.NOTE - 1] || ''),
      receipt: String(r[COL.RECEIPT - 1] || '')
    });
  }

  // กรอง
  let filtered = rows;
  if (params.startDate) {
    const s = new Date(params.startDate);
    filtered = filtered.filter(r => r.date && new Date(r.date) >= s);
  }
  if (params.endDate) {
    const e = new Date(params.endDate);
    filtered = filtered.filter(r => r.date && new Date(r.date) <= e);
  }
  if (params.type) filtered = filtered.filter(r => r.type === params.type);
  if (params.category) filtered = filtered.filter(r => r.category === params.category);
  if (params.account) filtered = filtered.filter(r => r.account === params.account);
  if (params.person) filtered = filtered.filter(r => r.person === params.person);

  // เรียงใหม่ก่อน (รองรับวันที่ว่าง)
  filtered.sort((a, b) => {
    const da = a.date ? new Date(a.date).getTime() : 0;
    const db = b.date ? new Date(b.date).getTime() : 0;
    return db - da;
  });
  return filtered;
}

/**
 * Debug function — รันเพื่อตรวจสอบว่าโค้ดอ่านข้อมูลได้กี่รายการ
 */
function debugCheckData() {
  const sh = getSS().getSheetByName(SHEET_NAMES.TRANSACTIONS);
  if (!sh) {
    Logger.log('❌ ไม่พบชีท Transactions');
    return;
  }

  const lastRow = sh.getLastRow();
  const lastCol = sh.getLastColumn();
  Logger.log('📊 Sheet info: lastRow=' + lastRow + ', lastCol=' + lastCol);

  const txs = getTransactions({});
  Logger.log('✅ อ่านรายการได้: ' + txs.length + ' รายการ');

  if (txs.length > 0) {
    Logger.log('📝 รายการแรก: ' + JSON.stringify(txs[0]));
    Logger.log('📝 รายการสุดท้าย: ' + JSON.stringify(txs[txs.length - 1]));

    const types = {};
    const persons = {};
    const accounts = {};
    txs.forEach(t => {
      types[t.type] = (types[t.type] || 0) + 1;
      persons[t.person] = (persons[t.person] || 0) + 1;
      accounts[t.account] = (accounts[t.account] || 0) + 1;
    });
    Logger.log('📊 แยกตามประเภท: ' + JSON.stringify(types));
    Logger.log('👥 แยกตามคน: ' + JSON.stringify(persons));
    Logger.log('🏦 แยกตามบัญชี: ' + JSON.stringify(accounts));

    const d = getDashboard({});
    Logger.log('💰 Dashboard: ' + JSON.stringify(d));
  }

  const msg = '✅ อ่านข้อมูลได้ ' + txs.length + ' รายการ\n\nดู Logger (View → Logs หรือ Ctrl+Enter) เพื่อดูรายละเอียด';
  try { SpreadsheetApp.getUi().alert(msg); } catch (e) {}
  return { total: txs.length, data: txs.slice(0, 5) };
}

function addTransaction(p) {
  const sh = getSS().getSheetByName(SHEET_NAMES.TRANSACTIONS);
  const id = 'TX' + Date.now() + Math.floor(Math.random() * 1000);
  const now = new Date();
  sh.appendRow([
    id,
    p.date || formatDate(now),
    p.type,
    p.category,
    Number(p.amount),
    p.account || '',
    p.person || '',
    p.note || '',
    p.receipt || '',
    now
  ]);
  return { id: id, message: 'บันทึกสำเร็จ' };
}

function updateTransaction(p) {
  const sh = getSS().getSheetByName(SHEET_NAMES.TRANSACTIONS);
  const data = sh.getDataRange().getValues();
  for (let i = 1; i < data.length; i++) {
    if (data[i][0] === p.id) {
      const row = i + 1;
      if (p.date !== undefined)     sh.getRange(row, COL.DATE).setValue(p.date);
      if (p.type !== undefined)     sh.getRange(row, COL.TYPE).setValue(p.type);
      if (p.category !== undefined) sh.getRange(row, COL.CATEGORY).setValue(p.category);
      if (p.amount !== undefined)   sh.getRange(row, COL.AMOUNT).setValue(Number(p.amount));
      if (p.account !== undefined)  sh.getRange(row, COL.ACCOUNT).setValue(p.account);
      if (p.person !== undefined)   sh.getRange(row, COL.PERSON).setValue(p.person);
      if (p.note !== undefined)     sh.getRange(row, COL.NOTE).setValue(p.note);
      if (p.receipt !== undefined)  sh.getRange(row, COL.RECEIPT).setValue(p.receipt);
      return { message: 'แก้ไขสำเร็จ' };
    }
  }
  throw new Error('ไม่พบรายการ ID: ' + p.id);
}

function deleteTransaction(p) {
  const sh = getSS().getSheetByName(SHEET_NAMES.TRANSACTIONS);
  const data = sh.getDataRange().getValues();
  for (let i = 1; i < data.length; i++) {
    if (data[i][0] === p.id) {
      sh.deleteRow(i + 1);
      return { message: 'ลบสำเร็จ' };
    }
  }
  throw new Error('ไม่พบรายการ');
}

// ════════════════════════════════════════════════════════════════
//  DASHBOARD
// ════════════════════════════════════════════════════════════════

function getDashboard(params) {
  params = params || {};
  const person = params.person || null;  // null = ทุกคน
  const account = params.account || null;

  const txs = getTransactions({ person: person, account: account });

  const today = new Date();
  const thisMonth = today.getMonth();
  const thisYear = today.getFullYear();
  const lastMonth = (thisMonth - 1 + 12) % 12;
  const lastMonthYear = thisMonth === 0 ? thisYear - 1 : thisYear;
  const todayStr = formatDate(today);

  let totalIncome = 0, totalExpense = 0;
  let monthIncome = 0, monthExpense = 0;
  let lastMonthIncome = 0, lastMonthExpense = 0;
  let todayIncome = 0, todayExpense = 0;
  let yearIncome = 0, yearExpense = 0;

  // per-person breakdown
  const byPerson = {};
  const byAccount = {};

  txs.forEach(t => {
    const d = new Date(t.date);
    const amt = Number(t.amount) || 0;
    const isIncome = t.type === 'รับ';

    if (isIncome) totalIncome += amt;
    else totalExpense += amt;

    if (d.getFullYear() === thisYear) {
      if (isIncome) yearIncome += amt;
      else yearExpense += amt;
    }

    if (d.getMonth() === thisMonth && d.getFullYear() === thisYear) {
      if (isIncome) monthIncome += amt;
      else monthExpense += amt;
    }

    if (d.getMonth() === lastMonth && d.getFullYear() === lastMonthYear) {
      if (isIncome) lastMonthIncome += amt;
      else lastMonthExpense += amt;
    }

    if (formatDate(d) === todayStr) {
      if (isIncome) todayIncome += amt;
      else todayExpense += amt;
    }

    // by person
    const pp = t.person || '(ไม่ระบุ)';
    if (!byPerson[pp]) byPerson[pp] = { income: 0, expense: 0 };
    if (isIncome) byPerson[pp].income += amt;
    else byPerson[pp].expense += amt;

    // by account
    const aa = t.account || '(ไม่ระบุ)';
    if (!byAccount[aa]) byAccount[aa] = { income: 0, expense: 0 };
    if (isIncome) byAccount[aa].income += amt;
    else byAccount[aa].expense += amt;
  });

  return {
    balance: totalIncome - totalExpense,
    totalIncome: totalIncome,
    totalExpense: totalExpense,
    yearIncome: yearIncome,
    yearExpense: yearExpense,
    yearNet: yearIncome - yearExpense,
    monthIncome: monthIncome,
    monthExpense: monthExpense,
    monthNet: monthIncome - monthExpense,
    lastMonthIncome: lastMonthIncome,
    lastMonthExpense: lastMonthExpense,
    todayIncome: todayIncome,
    todayExpense: todayExpense,
    transactionCount: txs.length,
    byPerson: byPerson,
    byAccount: byAccount
  };
}

// ════════════════════════════════════════════════════════════════
//  STATS (Charts)
// ════════════════════════════════════════════════════════════════

function getStats(params) {
  params = params || {};
  const person = params.person || null;
  const txs = getTransactions({ person: person });

  const today = new Date();
  const startOfMonth = new Date(today.getFullYear(), today.getMonth(), 1);
  const monthTxs = txs.filter(t => new Date(t.date) >= startOfMonth);

  // สี default ตามหมวดหมู่
  const palette = ['#87a96b', '#c9a961', '#a85a3a', '#85a5b8', '#c08497', '#9b7e5e', '#7ba88f', '#b8a3d4', '#5e8b9b', '#d4ba7e', '#a09b8c', '#e8a87c'];

  // สัดส่วนหมวดหมู่รายจ่าย (เดือนนี้)
  const expenseByCategory = {};
  const incomeByCategory = {};
  monthTxs.forEach(t => {
    const isIncome = t.type === 'รับ';
    const target = isIncome ? incomeByCategory : expenseByCategory;
    const cat = t.category || '(ไม่ระบุ)';
    if (!target[cat]) target[cat] = { name: cat, amount: 0, count: 0 };
    target[cat].amount += Number(t.amount);
    target[cat].count += 1;
  });

  const expenseArr = Object.values(expenseByCategory).sort((a, b) => b.amount - a.amount);
  const incomeArr = Object.values(incomeByCategory).sort((a, b) => b.amount - a.amount);
  expenseArr.forEach((c, i) => c.color = palette[i % palette.length]);
  incomeArr.forEach((c, i) => c.color = palette[i % palette.length]);

  // แนวโน้ม 7 วัน
  const weeklyTrend = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date(today);
    d.setDate(d.getDate() - i);
    const dStr = formatDate(d);
    let inc = 0, exp = 0;
    txs.forEach(t => {
      if (formatDate(new Date(t.date)) === dStr) {
        if (t.type === 'รับ') inc += Number(t.amount);
        else exp += Number(t.amount);
      }
    });
    weeklyTrend.push({ date: dStr, income: inc, expense: exp });
  }

  // แนวโน้ม 6 เดือน
  const monthlyTrend = [];
  for (let i = 5; i >= 0; i--) {
    const d = new Date(today.getFullYear(), today.getMonth() - i, 1);
    const m = d.getMonth(), y = d.getFullYear();
    let inc = 0, exp = 0;
    txs.forEach(t => {
      const td = new Date(t.date);
      if (td.getMonth() === m && td.getFullYear() === y) {
        if (t.type === 'รับ') inc += Number(t.amount);
        else exp += Number(t.amount);
      }
    });
    monthlyTrend.push({
      label: (d.getMonth() + 1) + '/' + (d.getFullYear() + 543).toString().slice(-2),
      income: inc,
      expense: exp
    });
  }

  return {
    expenseByCategory: expenseArr,
    incomeByCategory: incomeArr,
    weeklyTrend: weeklyTrend,
    monthlyTrend: monthlyTrend
  };
}

// ════════════════════════════════════════════════════════════════
//  TAX CALCULATION (40(8) — ขายแผนการสอน หักเหมา 60%)
// ════════════════════════════════════════════════════════════════

/**
 * คำนวณภาษีตามอัตราขั้นบันไดบุคคลธรรมดา 2568
 *   0 - 150,000   : ยกเว้น
 *   150,001 - 300,000 : 5%
 *   300,001 - 500,000 : 10%
 *   500,001 - 750,000 : 15%
 *   750,001 - 1,000,000 : 20%
 *   1,000,001 - 2,000,000 : 25%
 *   2,000,001 - 5,000,000 : 30%
 *   5,000,001+ : 35%
 */
function calculateTax(netIncome) {
  if (netIncome <= 150000) return 0;
  let tax = 0;
  const brackets = [
    { limit: 150000,  rate: 0 },
    { limit: 300000,  rate: 0.05 },
    { limit: 500000,  rate: 0.10 },
    { limit: 750000,  rate: 0.15 },
    { limit: 1000000, rate: 0.20 },
    { limit: 2000000, rate: 0.25 },
    { limit: 5000000, rate: 0.30 },
    { limit: Infinity, rate: 0.35 }
  ];

  let prevLimit = 0;
  for (let i = 0; i < brackets.length; i++) {
    const b = brackets[i];
    if (netIncome <= b.limit) {
      tax += (netIncome - prevLimit) * b.rate;
      return tax;
    } else {
      tax += (b.limit - prevLimit) * b.rate;
      prevLimit = b.limit;
    }
  }
  return tax;
}

function getTax(params) {
  params = params || {};
  const year = params.year || new Date().getFullYear();
  const persons = params.persons || getSettings().persons;

  const allTxs = getTransactions({});
  const deductions = getDeductions();

  const results = persons.map(person => {
    const personTxs = allTxs.filter(t => t.person === person);
    const yearTxs = personTxs.filter(t => {
      const d = new Date(t.date);
      return d.getFullYear() === year;
    });

    let grossIncome = 0;
    let totalExpense = 0;
    yearTxs.forEach(t => {
      if (t.type === 'รับ') grossIncome += Number(t.amount);
      else totalExpense += Number(t.amount);
    });

    // หักค่าใช้จ่ายเหมา 60% (40(8))
    const expenseDeduction = Math.round(grossIncome * 0.60);
    const incomeAfterExpense = grossIncome - expenseDeduction;

    // หักลดหย่อน
    const d = deductions[person] || { personal: 60000, social: 0, insure: 0, fund: 0, donate: 0, other: 0 };
    const totalDeductions = (d.personal || 0) + (d.social || 0) + (d.insure || 0) + (d.fund || 0) + (d.donate || 0) + (d.other || 0);

    const netIncome = Math.max(0, incomeAfterExpense - totalDeductions);
    const tax = calculateTax(netIncome);

    return {
      person: person,
      year: year,
      yearBE: year + 543,
      grossIncome: grossIncome,
      actualExpense: totalExpense,
      expenseDeduction: expenseDeduction,       // หักเหมา 60%
      incomeAfterExpense: incomeAfterExpense,
      deductions: d,
      totalDeductions: totalDeductions,
      netIncome: netIncome,
      tax: Math.round(tax),
      effectiveRate: netIncome > 0 ? (tax / grossIncome * 100) : 0
    };
  });

  return results;
}

function getDeductions() {
  const sh = getSS().getSheetByName(SHEET_NAMES.KV);
  if (!sh) return {};
  const data = sh.getDataRange().getValues();
  const result = {};
  for (let i = 1; i < data.length; i++) {
    const key = String(data[i][0] || '');
    const value = String(data[i][1] || '');
    if (key.indexOf('deduct:') === 0) {
      const person = key.substring(7);
      try {
        result[person] = JSON.parse(value);
      } catch (e) {
        result[person] = { personal: 60000, social: 0, insure: 0, fund: 0, donate: 0, other: 0 };
      }
    }
  }
  return result;
}

function updateDeductions(p) {
  const sh = getSS().getSheetByName(SHEET_NAMES.KV);
  if (!sh) throw new Error('ไม่พบชีท KV');
  const key = 'deduct:' + p.person;
  const value = JSON.stringify(p.deductions);

  const data = sh.getDataRange().getValues();
  for (let i = 1; i < data.length; i++) {
    if (data[i][0] === key) {
      sh.getRange(i + 1, 2).setValue(value);
      return { message: 'อัปเดตสำเร็จ' };
    }
  }
  // ยังไม่มี — เพิ่มใหม่
  sh.appendRow([key, value]);
  return { message: 'เพิ่มสำเร็จ' };
}

// ════════════════════════════════════════════════════════════════
//  RECURRING
// ════════════════════════════════════════════════════════════════

function getRecurring() {
  const sh = getSS().getSheetByName(SHEET_NAMES.RECURRING);
  if (!sh) return [];
  const data = sh.getDataRange().getValues();
  if (data.length <= 1) return [];
  const rows = [];
  for (let i = 1; i < data.length; i++) {
    const r = data[i];
    if (!r[0]) continue;
    rows.push({
      id: r[0],
      name: r[1],
      type: r[2],
      category: r[3],
      amount: Number(r[4]) || 0,
      account: r[5] || '',
      person: r[6] || '',
      dayOfMonth: Number(r[7]) || 1,
      active: r[8] === true || r[8] === 'TRUE' || r[8] === 'true',
      lastRun: r[9] || ''
    });
  }
  return rows;
}

function addRecurring(p) {
  const sh = getSS().getSheetByName(SHEET_NAMES.RECURRING);
  const id = 'REC' + Date.now();
  sh.appendRow([
    id, p.name, p.type, p.category,
    Number(p.amount), p.account || '', p.person || '',
    Number(p.dayOfMonth) || 1, p.active !== false, ''
  ]);
  return { id: id, message: 'เพิ่มสำเร็จ' };
}

function updateRecurring(p) {
  const sh = getSS().getSheetByName(SHEET_NAMES.RECURRING);
  const data = sh.getDataRange().getValues();
  for (let i = 1; i < data.length; i++) {
    if (data[i][0] === p.id) {
      const row = i + 1;
      if (p.name !== undefined)       sh.getRange(row, 2).setValue(p.name);
      if (p.type !== undefined)       sh.getRange(row, 3).setValue(p.type);
      if (p.category !== undefined)   sh.getRange(row, 4).setValue(p.category);
      if (p.amount !== undefined)     sh.getRange(row, 5).setValue(Number(p.amount));
      if (p.account !== undefined)    sh.getRange(row, 6).setValue(p.account);
      if (p.person !== undefined)     sh.getRange(row, 7).setValue(p.person);
      if (p.dayOfMonth !== undefined) sh.getRange(row, 8).setValue(Number(p.dayOfMonth));
      if (p.active !== undefined)     sh.getRange(row, 9).setValue(p.active);
      return { message: 'แก้ไขสำเร็จ' };
    }
  }
  throw new Error('ไม่พบรายการประจำ');
}

function deleteRecurring(p) {
  const sh = getSS().getSheetByName(SHEET_NAMES.RECURRING);
  const data = sh.getDataRange().getValues();
  for (let i = 1; i < data.length; i++) {
    if (data[i][0] === p.id) {
      sh.deleteRow(i + 1);
      return { message: 'ลบสำเร็จ' };
    }
  }
  throw new Error('ไม่พบรายการ');
}

function runRecurringNow() {
  const sh = getSS().getSheetByName(SHEET_NAMES.RECURRING);
  if (!sh) return { created: 0 };
  const data = sh.getDataRange().getValues();
  if (data.length <= 1) return { created: 0 };

  const today = new Date();
  const currentDay = today.getDate();
  const currentMonth = today.getMonth();
  const currentYear = today.getFullYear();

  let created = 0;
  for (let i = 1; i < data.length; i++) {
    const r = data[i];
    const [id, name, type, category, amount, account, person, dayOfMonth, active, lastRun] = r;
    const isActive = active === true || active === 'TRUE' || active === 'true';
    if (!isActive) continue;
    if (currentDay < Number(dayOfMonth)) continue;

    if (lastRun) {
      const last = new Date(lastRun);
      if (last.getMonth() === currentMonth && last.getFullYear() === currentYear) continue;
    }

    addTransaction({
      date: formatDate(today),
      type: type,
      category: category,
      amount: amount,
      account: account,
      person: person,
      note: '[รายการประจำ] ' + name
    });

    sh.getRange(i + 1, 10).setValue(today);
    created++;
  }

  return { created: created, message: 'สร้าง ' + created + ' รายการ' };
}

// ════════════════════════════════════════════════════════════════
//  RECEIPT UPLOAD
// ════════════════════════════════════════════════════════════════

function uploadReceipt(p) {
  if (!p.base64) throw new Error('ไม่มีไฟล์');

  let folder;
  const folders = DriveApp.getFoldersByName(RECEIPT_FOLDER_NAME);
  if (folders.hasNext()) folder = folders.next();
  else folder = DriveApp.createFolder(RECEIPT_FOLDER_NAME);

  const bytes = Utilities.base64Decode(p.base64);
  const blob = Utilities.newBlob(bytes, p.mimeType || 'image/jpeg', p.filename || ('receipt_' + Date.now() + '.jpg'));
  const file = folder.createFile(blob);
  file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);

  return {
    fileId: file.getId(),
    url: 'https://drive.google.com/uc?export=view&id=' + file.getId()
  };
}

// ════════════════════════════════════════════════════════════════
//  IMPORT / EXPORT
// ════════════════════════════════════════════════════════════════

function exportAll() {
  return {
    transactions: getTransactions({}),
    settings: getSettings(),
    recurring: getRecurring(),
    deductions: getDeductions(),
    exportedAt: new Date()
  };
}

function importTransactions(p) {
  if (!p.rows || !Array.isArray(p.rows)) throw new Error('ไม่มีข้อมูล');
  const sh = getSS().getSheetByName(SHEET_NAMES.TRANSACTIONS);
  const now = new Date();
  const newRows = p.rows.map((r, i) => [
    'IMP' + Date.now() + i,
    r.date,
    r.type,
    r.category,
    Number(r.amount),
    r.account || '',
    r.person || '',
    r.note || '',
    '',
    now
  ]);
  if (newRows.length > 0) {
    sh.getRange(sh.getLastRow() + 1, 1, newRows.length, 10).setValues(newRows);
  }
  return { imported: newRows.length };
}

// ════════════════════════════════════════════════════════════════
//  UTILITIES
// ════════════════════════════════════════════════════════════════

function formatDate(d) {
  if (!(d instanceof Date)) d = new Date(d);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return y + '-' + m + '-' + day;
}

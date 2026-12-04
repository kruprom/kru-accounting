# 💰 MoneyFlow — ครูพร้อมสอน (GitHub Pages Edition)

ระบบบันทึกรายรับ-รายจ่ายพร้อมคำนวณภาษีแยก 3 คน
**Frontend บน GitHub Pages + Backend บน Google Apps Script**

---

## 📦 ไฟล์ในชุดนี้

| ไฟล์ | หน้าที่ | อยู่ที่ไหน |
|------|--------|---------|
| `Code.gs` | Backend API | 🟢 Google Apps Script |
| `index.html` | Frontend UI | 🔵 GitHub Pages |
| `manifest.json` | PWA manifest | 🔵 GitHub Pages |
| `sw.js` | Service Worker (offline) | 🔵 GitHub Pages |
| `README.md` | คู่มือนี้ | - |

---

## 🚀 ติดตั้ง 2 ส่วน (15 นาที)

### 🟢 ส่วนที่ 1: Backend บน Apps Script (5 นาที)

#### ขั้นที่ 1: เปิด Google Sheets ของคุณ
```
https://docs.google.com/spreadsheets/d/1-22g3A5IcJJqq_law5XFYJMgZEZ-NI_FGi6gCHv8NvY/edit
```

#### ขั้นที่ 2: เปิด Apps Script
- Google Sheets → **ส่วนขยาย → Apps Script**

#### ขั้นที่ 3: วาง Code.gs
- คลิกไฟล์ `รหัส.gs` (Code.gs) → ลบโค้ดเดิม → วาง **Code.gs** จากชุดนี้
- ⚠️ **ลบไฟล์ Index.html ที่มีอยู่ออก** (เวอร์ชันนี้ไม่ต้องใช้แล้ว)
- กด **Ctrl+S** บันทึก

#### ขั้นที่ 4: รัน setupDatabase
- เลือกฟังก์ชัน **`setupDatabase`** จาก dropdown → กด **▶ เรียกใช้**
- อนุญาตสิทธิ์ (ครั้งแรก)

#### ขั้นที่ 5: Deploy เป็น Web App
1. มุมขวาบน → **การทำให้ใช้งานได้ (Deploy) → การติดตั้งใช้งานใหม่**
2. คลิก ⚙ → **เว็บแอป (Web app)**
3. ตั้งค่า:
   - คำอธิบาย: `MoneyFlow v2 API`
   - เรียกใช้เป็น: **ตัวฉัน (Me)**
   - ใครเข้าถึงได้: **ทุกคน (Anyone)** ⚠️ **สำคัญ** — ต้องเป็น "ทุกคน" ไม่งั้น GitHub Pages เรียก API ไม่ได้
4. **ติดตั้งใช้งาน (Deploy)**
5. **คัดลอก URL** (ลงท้าย `/exec`) เก็บไว้ใช้ขั้นที่ 2

> 🔐 **ปลอดภัยไหม?** URL นี้ใครก็เรียกได้ก็จริง แต่ Apps Script รันในนามของคุณ มีเฉพาะฟังก์ชันที่เขียนใน Code.gs เท่านั้นที่ทำงานได้ — ข้อมูลใน Sheet คนอื่นจะไม่สามารถเห็นได้โดยตรง เว้นแต่รู้ Sheet ID

#### ขั้นที่ 6: ทดสอบ API
เปิด URL ในเบราว์เซอร์ตรงๆ (เพิ่ม `?action=ping` ต่อท้าย):
```
https://script.google.com/macros/s/.../exec?action=ping
```

ควรเห็น:
```json
{"ok":true,"data":{"service":"MoneyFlow v2 API","status":"online",...}}
```

---

### 🔵 ส่วนที่ 2: Frontend บน GitHub Pages (10 นาที)

#### ขั้นที่ 1: แก้ URL ใน index.html

เปิดไฟล์ `index.html` ด้วย Notepad / VSCode หา:
```javascript
const API_URL = 'YOUR_APPS_SCRIPT_WEBAPP_URL_HERE';
```

แทนที่ด้วย URL ที่ copy มาจากขั้นก่อนหน้า:
```javascript
const API_URL = 'https://script.google.com/macros/s/AKfycbxxxx.../exec';
```

#### ขั้นที่ 2: สร้าง GitHub Repository

1. ไปที่ [github.com](https://github.com) → ล็อกอิน
2. มุมขวาบน + → **New repository**
3. ตั้งค่า:
   - Repository name: `moneyflow` (หรือชื่ออื่น)
   - **Public** ✅ (ต้อง public เท่านั้น ถ้าใช้ GitHub Pages ฟรี)
   - **Add a README file** (ติ๊กไว้)
4. กด **Create repository**

#### ขั้นที่ 3: อัปโหลดไฟล์

วิธี A: **ผ่านหน้าเว็บ (ง่ายสุด)**
1. ในหน้า repo คลิก **Add file → Upload files**
2. ลากไฟล์ 3 ตัวนี้มาวาง:
   - `index.html` (ที่แก้ API_URL แล้ว)
   - `manifest.json`
   - `sw.js`
3. กด **Commit changes**

วิธี B: **ผ่าน Git CLI** (ถ้าใช้คล่อง)
```bash
git clone https://github.com/USERNAME/moneyflow.git
cd moneyflow
cp /path/to/index.html .
cp /path/to/manifest.json .
cp /path/to/sw.js .
git add .
git commit -m "Initial MoneyFlow setup"
git push
```

#### ขั้นที่ 4: เปิด GitHub Pages

1. ในหน้า repo → **Settings** (แท็บด้านบน)
2. เมนูซ้าย → **Pages**
3. Source:
   - Branch: **main** (หรือ master)
   - Folder: **/ (root)**
4. กด **Save**
5. รอ 1-2 นาที → จะได้ URL:
   ```
   https://USERNAME.github.io/moneyflow/
   ```

#### ขั้นที่ 5: เปิดใช้งาน!

เปิด URL ที่ GitHub Pages ให้ในเบราว์เซอร์:
```
https://USERNAME.github.io/moneyflow/
```

🎉 ระบบพร้อมใช้งาน!

---

## 📱 ติดตั้งเป็นแอปบนมือถือ (PWA)

**iPhone (Safari):**
1. เปิด URL → แตะปุ่ม Share (🔗)
2. เลือก **Add to Home Screen**
3. ตั้งชื่อ "MoneyFlow"

**Android (Chrome):**
1. เปิด URL → เมนู (⋮)
2. เลือก **Install app** หรือ **Add to Home screen**

ไอคอนจะปรากฏบนหน้าจอเหมือนแอปจริง ✨
- รันแบบเต็มจอ (ไม่มี address bar)
- ใช้ offline ได้ (cache ผ่าน Service Worker)

---

## 🔄 เมื่อแก้ไขโค้ด

### แก้ Frontend (index.html, sw.js)
- อัปโหลดไฟล์ใหม่บน GitHub → รอ 1 นาที → Refresh หน้าเว็บ
- ⚠️ ถ้าไม่เห็นการเปลี่ยนแปลง: กด **Ctrl+F5** (hard reload) หรือรอ cache หมดอายุ
- Service Worker จะ **อัปเดต cache เมื่อเปลี่ยน CACHE_VERSION ใน sw.js**

### แก้ Backend (Code.gs)
1. แก้ใน Apps Script → Ctrl+S
2. **Deploy → Manage deployments → ✏️ → Version: New version → Deploy**
3. **URL เดิมยังใช้ได้** (ไม่ต้องแก้ API_URL ใหม่)

---

## 🛠 Troubleshooting

| ปัญหา | วิธีแก้ |
|-------|---------|
| "เชื่อมต่อ API ไม่ได้" | 1) ตรวจ API_URL ใน index.html ลงท้าย `/exec` 2) Deploy ตั้ง "Anyone" |
| CORS error | Apps Script ต้อง Deploy แบบ **"Who has access: Anyone"** |
| ข้อมูลไม่ขึ้น | เปิด `?action=ping` ใน browser ตรงๆ ดูว่า API ทำงานไหม |
| GitHub Pages 404 | รอ 2-3 นาทีหลัง Save ครั้งแรก, ตรวจว่า Branch/Folder ถูก |
| หน้าว่าง | เปิด Console (F12) ดู error, น่าจะเป็น API_URL ไม่ถูก |
| Service Worker ไม่อัปเดต | เปลี่ยน `CACHE_VERSION` ใน sw.js เป็นเวอร์ชันใหม่ |
| HTTPS cert error | ครั้งแรกอาจต้องรอ GitHub ออก cert ให้ 10-15 นาที |

---

## 🎨 ฟีเจอร์

✅ บันทึกรายรับ-รายจ่าย พร้อม **บัญชี + คนทำ**
✅ แนบใบเสร็จ (Google Drive)
✅ Dashboard แยกตามคน/บัญชี
✅ **คำนวณภาษีอัตโนมัติ** 40(8) หักเหมา 60%
✅ กราฟ 3 แบบ (7 วัน, สัดส่วน, 6 เดือน)
✅ รายการประจำ (ค่าเน็ต, Meta Verify)
✅ Export CSV
✅ **PWA** ติดตั้งเป็นแอป + ใช้ offline ได้
✅ โทน **Mint Sage** สบายตา + Font **Fraunces** อ่านง่าย

---

## 📝 Sheet IDs ที่ตั้งค่าไว้

```javascript
// ใน Code.gs
const SHEET_ID = '1-22g3A5IcJJqq_law5XFYJMgZEZ-NI_FGi6gCHv8NvY';
```

ถ้าเปลี่ยน Sheet ให้แก้ค่านี้

---

สร้างด้วย 💚 สำหรับครูหยุย • ครูพร้อมสอน™

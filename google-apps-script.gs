/**
 * كود الربط مع جوجل شيت - مدرسة صن رايز ستار (SRS)
 * معرف الشيت: 1FIUGoSi-9OJT2i_puG7GHuyQkq0j7BqUlBS7gf9HZ4g
 *
 * خطوات التفعيل:
 * 1. افتح ملف Google Sheet ثم من القائمة اختر: الإضافات (Extensions) > Apps Script
 * 2. امسح أي كود موجود والصق هذا الكود بالكامل ثم اضغط حفظ (Ctrl+S).
 * 3. اضغط على: نشر (Deploy) > نشر جديد (New deployment) > اختر النوع: تطبيق ويب (Web app).
 * 4. اجعل "Execute as": Me، و "Who has access": Anyone.
 * 5. اضغط Deploy وانسخ رابط الـ Web App والصقه في لوحة الإدارة بالموقع (أو في app.js).
 */

const SPREADSHEET_ID = "1FIUGoSi-9OJT2i_puG7GHuyQkq0j7BqUlBS7gf9HZ4g";
const SHEET_NAME = "استمارات_التقديم";
const USERS_SHEET_NAME = "المستخدمين";

const COLUMNS = [
  { key: "refNumber", header: "رقم الطلب" },
  { key: "createdAt", header: "تاريخ التسجيل" },
  { key: "applicationDate", header: "تاريخ سحب الطلب" },
  { key: "studentNameAr", header: "اسم الطالب (عربي)" },
  { key: "studentNameEn", header: "Student Name (English)" },
  { key: "birthDate", header: "تاريخ الميلاد" },
  { key: "birthPlace", header: "محل الميلاد" },
  { key: "nationality", header: "الجنسية" },
  { key: "studentNationalId", header: "الرقم القومي للطالب" },
  { key: "gender", header: "النوع" },
  { key: "religion", header: "الديانة" },
  { key: "ageDay", header: "السن - يوم" },
  { key: "ageMonth", header: "السن - شهر" },
  { key: "ageYear", header: "السن - سنة" },
  { key: "residenceAddress", header: "العنوان محل الإقامة" },
  { key: "targetStage", header: "المرحلة المتقدم إليها" },
  { key: "previousSchool", header: "المدرسة المحول منها" },
  { key: "eduDepartment", header: "الإدارة التابعة لها" },
  { key: "governorate", header: "محافظة" },
  { key: "secondLanguage", header: "اللغة الأجنبية الثانية" },
  { key: "talents", header: "المهارات والمواهب" },
  { key: "fatherName", header: "اسم الأب" },
  { key: "fatherNationalId", header: "رقم قومي الأب" },
  { key: "fatherQualification", header: "مؤهل الأب" },
  { key: "fatherJob", header: "وظيفة الأب" },
  { key: "fatherPhone", header: "تليفون الأب" },
  { key: "motherName", header: "اسم الأم" },
  { key: "motherNationalId", header: "رقم قومي الأم" },
  { key: "motherQualification", header: "مؤهل الأم" },
  { key: "motherJob", header: "وظيفة الأم" },
  { key: "motherPhone", header: "تليفون الأم" },
  { key: "detailedAddress", header: "العنوان تفصيلاً" },
  { key: "hasSiblings", header: "إخوة بالمدرسة" },
  { key: "howFoundSchool", header: "كيف تم التعرف على المدرسة" },
  { key: "schoolImpression", header: "الانطباع عن المدرسة" },
  { key: "wantBus", header: "الاشتراك بباص المدرسة" },
  { key: "examDate", header: "تاريخ الامتحان" },
  { key: "reExamDate", header: "تاريخ الإعادة" },
  { key: "interviewDate", header: "ميعاد المقابلة" },
  { key: "declGuardianName", header: "إقرار - اسم ولي الأمر" },
  { key: "declNationalId", header: "إقرار - الرقم القومي" },
  { key: "declStudentName", header: "إقرار - اسم الطالب" },
  { key: "declGrade", header: "إقرار - الصف" },
  { key: "declStage", header: "إقرار - المرحلة" },
  { key: "sigInstructions", header: "توقيع التعليمات" },
  { key: "sigDeclaration", header: "توقيع الإقرار" }
];

function getOrCreateSheet() {
  const ss = SpreadsheetApp.openById(SPREADSHEET_ID);
  let sheet = ss.getSheetByName(SHEET_NAME);
  if (!sheet) {
    sheet = ss.insertSheet(SHEET_NAME);
  }
  if (sheet.getLastRow() === 0) {
    const headers = COLUMNS.map((c) => c.header);
    sheet.appendRow(headers);
    const headerRange = sheet.getRange(1, 1, 1, headers.length);
    headerRange.setBackground("#0b2545").setFontColor("#ffffff").setFontWeight("bold");
    sheet.setFrozenRows(1);
    sheet.setRightToLeft(true);
  }
  return sheet;
}

function getOrCreateUsersSheet() {
  const ss = SpreadsheetApp.openById(SPREADSHEET_ID);
  let sheet = ss.getSheetByName(USERS_SHEET_NAME);
  if (!sheet) {
    sheet = ss.insertSheet(USERS_SHEET_NAME);
  }
  if (sheet.getLastRow() === 0) {
    const headers = ["اسم المستخدم", "كلمة المرور", "الاسم بالكامل", "الحالة"];
    sheet.appendRow(headers);
    const headerRange = sheet.getRange(1, 1, 1, headers.length);
    headerRange.setBackground("#0b2545").setFontColor("#ffffff").setFontWeight("bold");
    sheet.setFrozenRows(1);
    sheet.setRightToLeft(true);
    // مستخدم افتراضي مبدئي
    sheet.appendRow(["admin", "srs2027", "مدير النظام", "نشط"]);
  }
  return sheet;
}

function setupSheets() {
  getOrCreateSheet();
  getOrCreateUsersSheet();
}

function jsonResponse(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function doGet(e) {
  try {
    const sheet = getOrCreateSheet();
    const lastRow = sheet.getLastRow();
    if (lastRow <= 1) {
      return jsonResponse({ ok: true, records: [] });
    }
    const values = sheet.getRange(2, 1, lastRow - 1, COLUMNS.length).getValues();
    const tz = Session.getScriptTimeZone();
    const records = values
      .filter((row) => row[0] !== "")
      .map((row) => {
        const item = {};
        COLUMNS.forEach((col, idx) => {
          const val = row[idx];
          if (val instanceof Date) {
            item[col.key] = Utilities.formatDate(val, tz, "yyyy-MM-dd");
          } else {
            item[col.key] = val !== undefined && val !== null ? String(val) : "";
          }
        });
        return item;
      });
    return jsonResponse({ ok: true, records: records });
  } catch (err) {
    return jsonResponse({ ok: false, error: err.message });
  }
}

function doPost(e) {
  try {
    const payload = JSON.parse(e.postData.contents);
    const action = payload.action || "create";

    if (action === "login") {
      const username = String(payload.username || "").trim();
      const password = String(payload.password || "").trim();
      const usersSheet = getOrCreateUsersSheet();
      const lastUserRow = usersSheet.getLastRow();
      if (lastUserRow <= 1) {
        return jsonResponse({ ok: false, error: "لا يوجد مستخدمين مسجلين في الشيت" });
      }
      const rows = usersSheet.getRange(2, 1, lastUserRow - 1, 4).getValues();
      const matched = rows.find((r) => {
        const u = String(r[0] || "").trim();
        const p = String(r[1] || "").trim();
        const status = String(r[3] || "نشط").trim();
        return u === username && p === password && status !== "معطل";
      });
      if (!matched) {
        return jsonResponse({ ok: false, error: "اسم المستخدم أو كلمة المرور غير صحيحة" });
      }
      return jsonResponse({
        ok: true,
        user: {
          username: String(matched[0]).trim(),
          fullName: String(matched[2] || matched[0]).trim()
        }
      });
    }

    const record = payload.record || {};
    const sheet = getOrCreateSheet();

    if (action === "create") {
      const row = COLUMNS.map((col) => record[col.key] || "");
      sheet.appendRow(row);
      return jsonResponse({ ok: true, action: "create", refNumber: record.refNumber });
    }

    const lastRow = sheet.getLastRow();
    if (lastRow <= 1) {
      return jsonResponse({ ok: false, error: "لا توجد سجلات" });
    }

    const refValues = sheet.getRange(2, 1, lastRow - 1, 1).getValues();
    const rowIndex = refValues.findIndex((r) => String(r[0]) === String(record.refNumber));

    if (rowIndex === -1) {
      return jsonResponse({ ok: false, error: "الاستمارة غير موجودة" });
    }

    const sheetRowNumber = rowIndex + 2;

    if (action === "update") {
      const row = COLUMNS.map((col) => record[col.key] || "");
      sheet.getRange(sheetRowNumber, 1, 1, COLUMNS.length).setValues([row]);
      return jsonResponse({ ok: true, action: "update", refNumber: record.refNumber });
    }

    if (action === "delete") {
      sheet.deleteRow(sheetRowNumber);
      return jsonResponse({ ok: true, action: "delete", refNumber: record.refNumber });
    }

    return jsonResponse({ ok: false, error: "إجراء غير معروف" });
  } catch (err) {
    return jsonResponse({ ok: false, error: err.message });
  }
}

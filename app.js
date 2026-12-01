(() => {
  "use strict";

  const STORAGE_KEY = "srs_admission_form_v1";
  const APPS_STORAGE_KEY = "srs_applications_list_v1";
  const SHEETS_URL_KEY = "srs_google_sheets_webapp_url_v1";
  const ADMIN_PASS = "srs2027";
  const TOTAL_PAGES = 4;

  // ضع رابط Google Apps Script Web App هنا مباشرة إذا أردت ربطه لجميع المستخدمين تلقائياً:
  const DEFAULT_SHEETS_WEBAPP_URL = "https://script.google.com/macros/s/AKfycbzHff5UNWFX-Lc1qeCoNVjUrYFlrABxJx3bugvztXAKQxc_cok2YT56rtjbkExDiuW0Jw/exec";

  let currentPage = 0;
  let isAdminLoggedIn = false;
  let editingRefNumber = null;
  let lastSubmittedRecord = null;
  let applications = [];

  const signatures = {
    sigInstructions: "",
    sigDeclaration: "",
  };

  // DOM Elements
  const form = document.getElementById("admissionForm");
  const mainContent = document.getElementById("mainContent");
  const stepperBar = document.getElementById("stepperBar");
  const pages = Array.from(document.querySelectorAll(".form-page"));
  const stepItems = Array.from(document.querySelectorAll(".step-item"));
  const stepButtons = Array.from(document.querySelectorAll(".step-btn"));
  const btnPrev = document.getElementById("btnPrev");
  const btnNext = document.getElementById("btnNext");
  const btnSubmit = document.getElementById("btnSubmit");
  const wizardStatus = document.getElementById("wizardStatus");
  const btnPrint = document.getElementById("btnPrint");
  const btnReset = document.getElementById("btnReset");
  const copySigBtn = document.getElementById("copySigBtn");

  // Edit Mode Elements
  const editModeBanner = document.getElementById("editModeBanner");
  const editModeRef = document.getElementById("editModeRef");
  const btnCancelEdit = document.getElementById("btnCancelEdit");
  const studentAffairsIds = ["examDate", "reExamDate", "interviewDate"];

  // Modals & Toast
  const successModal = document.getElementById("successModal");
  const modalSummary = document.getElementById("modalSummary");
  const modalPrintBtn = document.getElementById("modalPrintBtn");
  const modalCloseBtn = document.getElementById("modalCloseBtn");
  const toastEl = document.getElementById("toast");

  // Admin Elements
  const btnAdminLogin = document.getElementById("btnAdminLogin");
  const adminLoginModal = document.getElementById("adminLoginModal");
  const adminLoginForm = document.getElementById("adminLoginForm");
  const adminUsernameInput = document.getElementById("adminUsernameInput");
  const adminPasswordInput = document.getElementById("adminPasswordInput");
  const btnSubmitAdminLogin = document.getElementById("btnSubmitAdminLogin");
  const btnCloseAdminLogin = document.getElementById("btnCloseAdminLogin");
  const adminPortal = document.getElementById("adminPortal");
  const sidebarLinks = Array.from(document.querySelectorAll(".sidebar-link"));
  const adminTabs = {
    dashboard: document.getElementById("adminTabDashboard"),
    applications: document.getElementById("adminTabApplications"),
  };
  const btnBackToForm = document.getElementById("btnBackToForm");
  const btnAdminLogout = document.getElementById("btnAdminLogout");
  const statTotal = document.getElementById("statTotal");
  const statBoys = document.getElementById("statBoys");
  const statGirls = document.getElementById("statGirls");
  const sidebarCountBadge = document.getElementById("sidebarCountBadge");
  const btnSyncSheets = document.getElementById("btnSyncSheets");
  const btnRefreshApps = document.getElementById("btnRefreshApps");
  const adminSearchInput = document.getElementById("adminSearchInput");
  const adminGenderFilter = document.getElementById("adminGenderFilter");
  const appsTableBody = document.getElementById("appsTableBody");

  const arabicDigits = ["١", "٢", "٣", "٤"];

  // ================= TOAST NOTIFICATION =================
  let toastTimer = null;
  function showToast(message, isError = false) {
    toastEl.textContent = message;
    toastEl.classList.toggle("error", isError);
    toastEl.classList.remove("hidden");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toastEl.classList.add("hidden");
    }, 3500);
  }

  // ================= GOOGLE SHEETS HELPERS =================
  function getSheetsUrl() {
    return DEFAULT_SHEETS_WEBAPP_URL.trim();
  }

  function updateSheetsStatusUI() {}

  async function sendToGoogleSheets(action, record) {
    const url = getSheetsUrl();
    if (!url) return { ok: false, skipped: true };

    try {
      const response = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify({ action, record }),
      });
      const data = await response.json();
      return data;
    } catch (err) {
      return { ok: false, error: err.message };
    }
  }

  async function fetchFromGoogleSheets() {
    const url = getSheetsUrl();
    if (!url) {
      showToast("يرجى إدخال رابط Web App أولاً للمزامنة مع جوجل شيت.", true);
      return;
    }
    try {
      showToast("جاري جلب الاستمارات من جوجل شيت...");
      const response = await fetch(`${url}?t=${Date.now()}`);
      const data = await response.json();
      if (data.ok && Array.isArray(data.records)) {
        applications = data.records;
        saveApplicationsLocal();
        renderAdminDashboard();
        renderApplicationsTable();
        showToast(`تم تحديث ${applications.length} استمارة من جوجل شيت.`);
      } else {
        showToast("تعذر قراءة البيانات من جوجل شيت.", true);
      }
    } catch {
      showToast("حدث خطأ أثناء الاتصال بجوجل شيت.", true);
    }
  }

  // ================= APPLICATIONS STORAGE =================
  function loadApplicationsLocal() {
    try {
      const raw = localStorage.getItem(APPS_STORAGE_KEY);
      applications = raw ? JSON.parse(raw) : [];
      if (!Array.isArray(applications)) applications = [];
    } catch {
      applications = [];
    }
  }

  function saveApplicationsLocal() {
    try {
      localStorage.setItem(APPS_STORAGE_KEY, JSON.stringify(applications));
    } catch {
      // Ignore quota issues
    }
  }

  function collectFormRecord(refNumber, createdAt) {
    const record = {
      refNumber,
      createdAt,
      sigInstructions: signatures.sigInstructions || "",
      sigDeclaration: signatures.sigDeclaration || "",
    };

    const inputs = form.querySelectorAll("input, select");
    inputs.forEach((el) => {
      const key = el.name || el.id;
      if (!key || el.type === "file") return;
      if (el.type === "radio") {
        if (el.checked) record[key] = el.value;
      } else {
        record[key] = el.value.trim();
      }
    });

    if (!record.gender) record.gender = "";
    return record;
  }

  // ================= DATE & AGE HELPERS =================
  function normalizeDateValue(val) {
    if (!val) return "";
    const str = String(val).trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(str)) return str;
    const parsed = new Date(str);
    if (Number.isNaN(parsed.getTime())) return str;
    const yyyy = parsed.getFullYear();
    const mm = String(parsed.getMonth() + 1).padStart(2, "0");
    const dd = String(parsed.getDate()).padStart(2, "0");
    return `${yyyy}-${mm}-${dd}`;
  }

  function calculateAgeOnOctFirst(birthDateStr) {
    const normalized = normalizeDateValue(birthDateStr);
    const ageDayEl = document.getElementById("ageDay");
    const ageMonthEl = document.getElementById("ageMonth");
    const ageYearEl = document.getElementById("ageYear");
    if (!ageDayEl || !ageMonthEl || !ageYearEl) return;

    if (!/^\d{4}-\d{2}-\d{2}$/.test(normalized)) {
      ageDayEl.value = "";
      ageMonthEl.value = "";
      ageYearEl.value = "";
      return;
    }

    const [by, bm, bd] = normalized.split("-").map(Number);
    const refYear = 2027;
    const refMonth = 10;
    const refDay = 1;

    if (
      by > refYear ||
      (by === refYear && bm > refMonth) ||
      (by === refYear && bm === refMonth && bd > refDay)
    ) {
      ageDayEl.value = 0;
      ageMonthEl.value = 0;
      ageYearEl.value = 0;
      return;
    }

    let years = refYear - by;
    let months = refMonth - bm;
    let days = refDay - bd;

    if (days < 0) {
      // الشهر السابق لأكتوبر هو سبتمبر (30 يوماً)
      days += 30;
      months -= 1;
    }
    if (months < 0) {
      months += 12;
      years -= 1;
    }

    ageDayEl.value = days;
    ageMonthEl.value = months;
    ageYearEl.value = years;
  }

  function fillFormFromRecord(record) {
    form.reset();
    clearInvalidMarks();

    Object.entries(record).forEach(([key, value]) => {
      if (key === "sigInstructions" || key === "sigDeclaration") return;
      const radios = form.querySelectorAll(`input[type="radio"][name="${key}"]`);
      if (radios.length) {
        radios.forEach((r) => {
          r.checked = r.value === value;
        });
        return;
      }
      const el = form.querySelector(`[name="${key}"]`) || document.getElementById(key);
      if (el) {
        if (el.type === "date") {
          el.value = normalizeDateValue(value);
        } else {
          el.value = value || "";
        }
      }
    });

    const birthVal = document.getElementById("birthDate").value;
    if (birthVal && (!document.getElementById("ageYear").value && !document.getElementById("ageMonth").value)) {
      calculateAgeOnOctFirst(birthVal);
    }

    renderSignature("sigInstructions", record.sigInstructions || "");
    renderSignature("sigDeclaration", record.sigDeclaration || "");
  }

  // ================= PAGE NAVIGATION =================
  function goToPage(index) {
    if (index < 0 || index >= TOTAL_PAGES) return;
    currentPage = index;

    pages.forEach((page, i) => {
      page.classList.toggle("active", i === currentPage);
    });

    stepItems.forEach((item, i) => {
      item.classList.toggle("active", i === currentPage);
      item.classList.toggle("completed", i < currentPage);
    });

    btnPrev.disabled = currentPage === 0;
    const isLast = currentPage === TOTAL_PAGES - 1;
    btnNext.classList.toggle("hidden", isLast);
    btnSubmit.classList.toggle("hidden", !isLast);

    wizardStatus.textContent = `صفحة ${arabicDigits[currentPage]} من ${arabicDigits[TOTAL_PAGES - 1]}`;

    if (currentPage === 2) {
      syncDeclarationDefaults();
    }

    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function syncDeclarationDefaults() {
    const studentNameAr = document.getElementById("studentNameAr").value.trim();
    const targetStage = document.getElementById("targetStage").value.trim();
    const declStudent = document.getElementById("declStudentName");
    const declStage = document.getElementById("declStage");

    if (studentNameAr && !declStudent.value.trim()) {
      declStudent.value = studentNameAr;
      saveState();
    }
    if (targetStage && !declStage.value.trim()) {
      declStage.value = targetStage;
      saveState();
    }
    updateCopySigButton();
  }

  // ================= SIGNATURE UPLOAD & COMPRESSION =================
  function compressSignatureImage(dataUrl, callback) {
    const img = new Image();
    img.onload = () => {
      const maxWidth = 340;
      const scale = img.width > maxWidth ? maxWidth / img.width : 1;
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      const ctx = canvas.getContext("2d");
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      callback(canvas.toDataURL("image/jpeg", 0.8));
    };
    img.onerror = () => callback(dataUrl);
    img.src = dataUrl;
  }

  function renderSignature(sigKey, dataUrl) {
    signatures[sigKey] = dataUrl || "";
    const placeholder = document.getElementById(`${sigKey}Placeholder`);
    const preview = document.getElementById(`${sigKey}Preview`);
    const img = document.getElementById(`${sigKey}Img`);

    if (dataUrl) {
      img.src = dataUrl;
      placeholder.classList.add("hidden");
      preview.classList.remove("hidden");
    } else {
      img.src = "";
      placeholder.classList.remove("hidden");
      preview.classList.add("hidden");
    }
    updateCopySigButton();
  }

  function updateCopySigButton() {
    if (!copySigBtn) return;
    const canCopy = Boolean(signatures.sigInstructions) && !signatures.sigDeclaration;
    copySigBtn.classList.toggle("hidden", !canCopy);
  }

  function handleSignatureFile(sigKey, file) {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      showToast("يرجى اختيار ملف صورة صالح (PNG أو JPG).", true);
      return;
    }
    if (file.size > 4 * 1024 * 1024) {
      showToast("حجم الصورة كبير جداً. الحد الأقصى ٤ ميجابايت.", true);
      return;
    }

    const reader = new FileReader();
    reader.onload = (e) => {
      compressSignatureImage(e.target.result, (compressedUrl) => {
        renderSignature(sigKey, compressedUrl);
        saveState();
        showToast("تم إرفاق صورة التوقيع بنجاح.");
      });
    };
    reader.readAsDataURL(file);
  }

  function setupSignatureDropzones() {
    document.querySelectorAll(".upload-dropzone").forEach((zone) => {
      const sigKey = zone.dataset.sigTarget;
      const input = document.getElementById(`${sigKey}Input`);

      input.addEventListener("change", (e) => {
        if (e.target.files && e.target.files[0]) {
          handleSignatureFile(sigKey, e.target.files[0]);
        }
      });

      zone.addEventListener("dragover", (e) => {
        e.preventDefault();
        zone.classList.add("dragover");
      });

      zone.addEventListener("dragleave", () => {
        zone.classList.remove("dragover");
      });

      zone.addEventListener("drop", (e) => {
        e.preventDefault();
        zone.classList.remove("dragover");
        if (e.dataTransfer.files && e.dataTransfer.files[0]) {
          handleSignatureFile(sigKey, e.dataTransfer.files[0]);
        }
      });
    });

    document.querySelectorAll(".change-sig-btn").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        const sigKey = btn.dataset.sig;
        document.getElementById(`${sigKey}Input`).click();
      });
    });

    document.querySelectorAll(".remove-sig-btn").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        const sigKey = btn.dataset.sig;
        document.getElementById(`${sigKey}Input`).value = "";
        renderSignature(sigKey, "");
        saveState();
        showToast("تم حذف صورة التوقيع.");
      });
    });

    if (copySigBtn) {
      copySigBtn.addEventListener("click", () => {
        if (signatures.sigInstructions) {
          renderSignature("sigDeclaration", signatures.sigInstructions);
          saveState();
          showToast("تم نسخ صورة التوقيع بنجاح.");
        }
      });
    }
  }

  // ================= DRAFT PERSISTENCE (LOCALSTORAGE) =================
  function saveState() {
    if (editingRefNumber) return; // Do not overwrite public draft while admin is editing a record
    const fields = {};
    const elements = form.querySelectorAll("input, select");
    elements.forEach((el) => {
      if (!el.name || el.disabled || el.type === "file") return;
      if (el.type === "radio") {
        if (el.checked) fields[el.name] = el.value;
      } else {
        fields[el.name] = el.value;
      }
    });

    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ fields, signatures }));
    } catch {
      // Ignore storage quota errors silently
    }
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const payload = JSON.parse(raw);

      if (payload.fields) {
        Object.entries(payload.fields).forEach(([name, value]) => {
          const radios = form.querySelectorAll(`input[type="radio"][name="${name}"]`);
          if (radios.length) {
            radios.forEach((r) => {
              r.checked = r.value === value;
            });
            return;
          }
          const el = form.querySelector(`[name="${name}"]`);
          if (el && !el.disabled) {
            el.value = value;
          }
        });
      }

      if (payload.signatures) {
        renderSignature("sigInstructions", payload.signatures.sigInstructions || "");
        renderSignature("sigDeclaration", payload.signatures.sigDeclaration || "");
      }
    } catch {
      // Ignore corrupted storage
    }
  }

  function setDefaultApplicationDate() {
    const dateInput = document.getElementById("applicationDate");
    if (!dateInput || dateInput.value) return;
    const now = new Date();
    const yyyy = now.getFullYear();
    const mm = String(now.getMonth() + 1).padStart(2, "0");
    const dd = String(now.getDate()).padStart(2, "0");
    dateInput.value = `${yyyy}-${mm}-${dd}`;
  }

  // ================= VALIDATION =================
  function clearInvalidMarks() {
    form.querySelectorAll(".invalid").forEach((el) => el.classList.remove("invalid"));
  }

  function validateAll() {
    clearInvalidMarks();
    const errors = [];
    let firstErrorPage = null;

    const requiredInputs = form.querySelectorAll("input[required]:not(:disabled)");
    requiredInputs.forEach((input) => {
      if (input.type === "radio") return;
      if (!input.value.trim()) {
        input.classList.add("invalid");
        const pageIndex = Number(input.closest(".form-page").dataset.page);
        if (firstErrorPage === null) firstErrorPage = pageIndex;
        errors.push(input);
      }
    });

    const genderChecked = form.querySelector('input[name="gender"]:checked');
    if (!genderChecked) {
      if (firstErrorPage === null) firstErrorPage = 0;
      errors.push("gender");
    }

    ["studentNationalId", "fatherNationalId", "motherNationalId", "declNationalId"].forEach((id) => {
      const el = document.getElementById(id);
      const val = el.value.trim();
      if (val && !/^\d{14}$/.test(val)) {
        el.classList.add("invalid");
        const pageIndex = Number(el.closest(".form-page").dataset.page);
        if (firstErrorPage === null) firstErrorPage = pageIndex;
        errors.push(id);
      }
    });

    if (!signatures.sigInstructions) {
      if (firstErrorPage === null) firstErrorPage = 1;
      errors.push("sigInstructions");
    }
    if (!signatures.sigDeclaration) {
      if (firstErrorPage === null) firstErrorPage = 2;
      errors.push("sigDeclaration");
    }

    if (errors.length > 0) {
      goToPage(firstErrorPage);
      if (!signatures.sigInstructions && firstErrorPage === 1) {
        showToast("يرجى إرفاق صورة توقيع ولي الأمر في صفحة التعليمات.", true);
      } else if (!signatures.sigDeclaration && firstErrorPage === 2) {
        showToast("يرجى إرفاق صورة توقيع ولي الأمر في صفحة الإقرار.", true);
      } else {
        showToast("يرجى استكمال الحقول المطلوبة والتأكد من صحة الرقم القومي (١٤ رقم).", true);
      }
      return false;
    }

    return true;
  }

  // ================= PRINT SHEET SYNC =================
  const DATE_PRINT_FIELDS = new Set(["applicationDate", "birthDate"]);

  function populatePrintSheet(customRecord = null) {
    document.querySelectorAll("[data-print]").forEach((target) => {
      const fieldName = target.getAttribute("data-print");
      let val = "";
      if (customRecord) {
        val = customRecord[fieldName] || "";
      } else {
        const input = form.querySelector(`[name="${fieldName}"]`) || document.getElementById(fieldName);
        val = input ? input.value.trim() : "";
      }
      if (DATE_PRINT_FIELDS.has(fieldName)) {
        val = normalizeDateValue(val);
      }
      target.textContent = val;
    });

    let genderVal = "";
    if (customRecord) {
      genderVal = customRecord.gender || "";
    } else {
      const genderChecked = form.querySelector('input[name="gender"]:checked');
      genderVal = genderChecked ? genderChecked.value : "";
    }
    document.querySelectorAll("[data-print-gender]").forEach((box) => {
      box.textContent = box.getAttribute("data-print-gender") === genderVal ? "✔" : "";
    });

    const sigInstData = customRecord ? customRecord.sigInstructions : signatures.sigInstructions;
    const printSigInst = document.getElementById("printSigInstructions");
    if (printSigInst) {
      if (sigInstData) {
        printSigInst.src = sigInstData;
        printSigInst.classList.remove("hidden");
      } else {
        printSigInst.src = "";
        printSigInst.classList.add("hidden");
      }
    }

    const sigDeclData = customRecord ? customRecord.sigDeclaration : signatures.sigDeclaration;
    const printSigDecl = document.getElementById("printSigDeclaration");
    if (printSigDecl) {
      if (sigDeclData) {
        printSigDecl.src = sigDeclData;
        printSigDecl.classList.remove("hidden");
      } else {
        printSigDecl.src = "";
        printSigDecl.classList.add("hidden");
      }
    }
  }

  function triggerPrint(customRecord = null) {
    populatePrintSheet(customRecord);
    window.print();
  }

  // ================= ADMIN PORTAL & CRUD =================
  function setStudentAffairsEditable(isEditable) {
    studentAffairsIds.forEach((id) => {
      const el = document.getElementById(id);
      if (!el) return;
      el.disabled = !isEditable;
      el.readOnly = !isEditable;
    });
  }

  function showAdminPortal(tabName = "dashboard") {
    if (!isAdminLoggedIn) return;
    mainContent.classList.add("hidden");
    stepperBar.classList.add("hidden");
    adminPortal.classList.remove("hidden");
    switchAdminTab(tabName);
    renderAdminDashboard();
    renderApplicationsTable();
  }

  function showPublicForm() {
    adminPortal.classList.add("hidden");
    stepperBar.classList.remove("hidden");
    mainContent.classList.remove("hidden");
  }

  function switchAdminTab(tabName) {
    sidebarLinks.forEach((link) => {
      link.classList.toggle("active", link.dataset.adminTab === tabName);
    });
    Object.entries(adminTabs).forEach(([key, el]) => {
      el.classList.toggle("active", key === tabName);
    });
  }

  function renderAdminDashboard() {
    const total = applications.length;
    const boys = applications.filter((a) => a.gender === "ذكر").length;
    const girls = applications.filter((a) => a.gender === "أنثى").length;

    statTotal.textContent = total;
    statBoys.textContent = boys;
    statGirls.textContent = girls;
    sidebarCountBadge.textContent = total;
    updateSheetsStatusUI();
  }

  function renderApplicationsTable() {
    const search = (adminSearchInput.value || "").trim().toLowerCase();
    const genderFilter = adminGenderFilter.value;

    const filtered = applications.filter((app) => {
      const matchesGender = !genderFilter || app.gender === genderFilter;
      if (!matchesGender) return false;
      if (!search) return true;
      const haystack = `${app.refNumber} ${app.studentNameAr} ${app.studentNameEn} ${app.studentNationalId} ${app.fatherPhone}`.toLowerCase();
      return haystack.includes(search);
    });

    if (filtered.length === 0) {
      appsTableBody.innerHTML = `<tr><td colspan="7" class="empty-cell">لا توجد استمارات مطابقة للبحث.</td></tr>`;
      return;
    }

    appsTableBody.innerHTML = filtered
      .map((app) => {
        const genderBadge =
          app.gender === "ذكر"
            ? `<span class="gender-badge gender-boy">ذكر</span>`
            : `<span class="gender-badge gender-girl">أنثى</span>`;

        return `
          <tr>
            <td><strong>${escapeHtml(app.refNumber)}</strong></td>
            <td>${escapeHtml(app.studentNameAr || "-")}</td>
            <td>${genderBadge}</td>
            <td>${escapeHtml(app.targetStage || "-")}</td>
            <td dir="ltr">${escapeHtml(app.fatherPhone || "-")}</td>
            <td>${escapeHtml(app.createdAt || app.applicationDate || "-")}</td>
            <td>
              <div class="action-icons">
                <button type="button" class="icon-btn icon-edit" data-action="edit" data-ref="${escapeHtml(app.refNumber)}" title="تعديل الاستمارة">✏️</button>
                <button type="button" class="icon-btn icon-print" data-action="print" data-ref="${escapeHtml(app.refNumber)}" title="طباعة الاستمارة PDF">🖨️</button>
                <button type="button" class="icon-btn icon-delete" data-action="delete" data-ref="${escapeHtml(app.refNumber)}" title="حذف الاستمارة">🗑️</button>
              </div>
            </td>
          </tr>
        `;
      })
      .join("");
  }

  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function startEditApplication(refNumber) {
    const record = applications.find((a) => a.refNumber === refNumber);
    if (!record) return;

    editingRefNumber = refNumber;
    editModeRef.textContent = refNumber;
    editModeBanner.classList.remove("hidden");
    btnSubmit.textContent = "💾 حفظ التعديلات";
    setStudentAffairsEditable(true);
    fillFormFromRecord(record);
    showPublicForm();
    goToPage(0);
    showToast(`جاري تعديل الاستمارة ${refNumber}`);
  }

  function exitEditMode() {
    editingRefNumber = null;
    editModeBanner.classList.add("hidden");
    btnSubmit.textContent = "✔ إرسال وتأكيد الاستمارة";
    setStudentAffairsEditable(false);
    form.reset();
    renderSignature("sigInstructions", "");
    renderSignature("sigDeclaration", "");
    loadState();
    setDefaultApplicationDate();
  }

  async function deleteApplication(refNumber) {
    if (!confirm(`هل أنت متأكد من حذف الاستمارة رقم ${refNumber}؟`)) return;
    applications = applications.filter((a) => a.refNumber !== refNumber);
    saveApplicationsLocal();
    renderAdminDashboard();
    renderApplicationsTable();

    const res = await sendToGoogleSheets("delete", { refNumber });
    if (res.ok) {
      showToast("تم حذف الاستمارة من الموقع ومن جوجل شيت.");
    } else {
      showToast("تم حذف الاستمارة محلياً.");
    }
  }

  // ================= EVENT LISTENERS =================
  stepButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
      goToPage(Number(btn.dataset.target));
    });
  });

  btnPrev.addEventListener("click", () => goToPage(currentPage - 1));
  btnNext.addEventListener("click", () => goToPage(currentPage + 1));

  function resetPublicForm() {
    form.reset();
    document.getElementById("sigInstructionsInput").value = "";
    document.getElementById("sigDeclarationInput").value = "";
    renderSignature("sigInstructions", "");
    renderSignature("sigDeclaration", "");
    localStorage.removeItem(STORAGE_KEY);
    clearInvalidMarks();
    setDefaultApplicationDate();
    goToPage(0);
  }

  btnPrint.addEventListener("click", () => triggerPrint());
  modalPrintBtn.addEventListener("click", () => triggerPrint(lastSubmittedRecord));
  window.addEventListener("beforeprint", () => {
    if (adminPortal.classList.contains("hidden")) {
      populatePrintSheet(!successModal.classList.contains("hidden") ? lastSubmittedRecord : null);
    }
  });
  modalCloseBtn.addEventListener("click", () => {
    successModal.classList.add("hidden");
    lastSubmittedRecord = null;
  });

  btnReset.addEventListener("click", () => {
    if (!confirm("هل أنت متأكد من مسح كافة البيانات والبدء من جديد؟")) return;
    resetPublicForm();
    showToast("تم مسح جميع البيانات.");
  });

  btnCancelEdit.addEventListener("click", () => {
    exitEditMode();
    showAdminPortal("applications");
  });

  form.addEventListener("input", (e) => {
    if (e.target.classList.contains("invalid")) {
      e.target.classList.remove("invalid");
    }
    if (e.target.id === "birthDate") {
      calculateAgeOnOctFirst(e.target.value);
    }
    saveState();
  });

  form.addEventListener("change", (e) => {
    if (e.target && e.target.id === "birthDate") {
      calculateAgeOnOctFirst(e.target.value);
    }
    saveState();
  });

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!validateAll()) return;

    if (editingRefNumber) {
      const existing = applications.find((a) => a.refNumber === editingRefNumber);
      const updatedRecord = collectFormRecord(
        editingRefNumber,
        existing ? existing.createdAt : new Date().toLocaleDateString("ar-EG")
      );
      const idx = applications.findIndex((a) => a.refNumber === editingRefNumber);
      if (idx !== -1) applications[idx] = updatedRecord;
      saveApplicationsLocal();

      const res = await sendToGoogleSheets("update", updatedRecord);
      showToast(res.ok ? "تم حفظ التعديلات في الموقع وجوجل شيت." : "تم حفظ التعديلات بنجاح.");
      exitEditMode();
      showAdminPortal("applications");
      return;
    }

    // Create new application
    const refNumber = `SRS-2027-${Math.floor(1000 + Math.random() * 9000)}`;
    const createdAt = new Date().toLocaleDateString("ar-EG");
    const newRecord = collectFormRecord(refNumber, createdAt);

    applications.unshift(newRecord);
    saveApplicationsLocal();

    btnSubmit.disabled = true;
    btnSubmit.textContent = "جاري الحفظ...";
    const res = await sendToGoogleSheets("create", newRecord);
    btnSubmit.disabled = false;
    btnSubmit.textContent = "✔ إرسال وتأكيد الاستمارة";

    const sheetsNote = res.ok
      ? "وتم حفظها في جوجل شيت بنجاح."
      : "تم حفظها بنجاح.";

    lastSubmittedRecord = newRecord;

    modalSummary.textContent = `تم تسجيل استمارة الطالب "${newRecord.studentNameAr}" (${newRecord.targetStage}) برقم طلب: ${refNumber} ${sheetsNote} تم تصفير الاستمارة لبدء طلب جديد، ويمكنك تحميل/طباعة نسخة PDF الآن.`;
    successModal.classList.remove("hidden");

    // تصفير الموقع بعد الحفظ مع إتاحة طباعة/تحميل الاستمارة المسجلة
    resetPublicForm();
    triggerPrint(lastSubmittedRecord);
  });

  // Admin Login & Portal Listeners
  btnAdminLogin.addEventListener("click", () => {
    if (isAdminLoggedIn) {
      showAdminPortal("dashboard");
    } else {
      adminUsernameInput.value = "";
      adminPasswordInput.value = "";
      adminLoginModal.classList.remove("hidden");
      setTimeout(() => adminUsernameInput.focus(), 50);
    }
  });

  btnCloseAdminLogin.addEventListener("click", () => {
    adminLoginModal.classList.add("hidden");
  });

  adminLoginForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const username = adminUsernameInput.value.trim();
    const password = adminPasswordInput.value.trim();
    if (!username || !password) {
      showToast("يرجى إدخال اسم المستخدم وكلمة المرور.", true);
      return;
    }

    const url = getSheetsUrl();
    if (!url) {
      if (username === "admin" && password === ADMIN_PASS) {
        isAdminLoggedIn = true;
        adminLoginModal.classList.add("hidden");
        showAdminPortal("dashboard");
        showToast("مرحباً بك في لوحة تحكم الإدارة.");
      } else {
        showToast("اسم المستخدم أو كلمة المرور غير صحيحة.", true);
      }
      return;
    }

    btnSubmitAdminLogin.disabled = true;
    btnSubmitAdminLogin.textContent = "جاري التحقق...";
    try {
      const response = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify({ action: "login", username, password }),
      });
      const data = await response.json();
      if (data.ok) {
        isAdminLoggedIn = true;
        adminLoginModal.classList.add("hidden");
        showAdminPortal("dashboard");
        fetchFromGoogleSheets();
        const displayName = data.user && data.user.fullName ? data.user.fullName : username;
        showToast(`مرحباً بك، ${displayName}`);
      } else {
        showToast(data.error || "اسم المستخدم أو كلمة المرور غير صحيحة.", true);
      }
    } catch {
      showToast("تعذر الاتصال بجوجل شيت للتحقق من بيانات الدخول.", true);
    } finally {
      btnSubmitAdminLogin.disabled = false;
      btnSubmitAdminLogin.textContent = "دخول";
    }
  });

  sidebarLinks.forEach((link) => {
    link.addEventListener("click", () => {
      switchAdminTab(link.dataset.adminTab);
    });
  });

  btnBackToForm.addEventListener("click", () => {
    if (editingRefNumber) exitEditMode();
    showPublicForm();
  });

  btnAdminLogout.addEventListener("click", () => {
    isAdminLoggedIn = false;
    if (editingRefNumber) exitEditMode();
    showPublicForm();
    showToast("تم تسجيل الخروج من لوحة الإدارة.");
  });

  btnSyncSheets.addEventListener("click", fetchFromGoogleSheets);
  btnRefreshApps.addEventListener("click", fetchFromGoogleSheets);

  adminSearchInput.addEventListener("input", renderApplicationsTable);
  adminGenderFilter.addEventListener("change", renderApplicationsTable);

  appsTableBody.addEventListener("click", (e) => {
    const btn = e.target.closest("button[data-action]");
    if (!btn) return;
    const action = btn.dataset.action;
    const refNumber = btn.dataset.ref;
    const record = applications.find((a) => a.refNumber === refNumber);
    if (!record) return;

    if (action === "edit") {
      startEditApplication(refNumber);
    } else if (action === "print") {
      triggerPrint(record);
    } else if (action === "delete") {
      deleteApplication(refNumber);
    }
  });

  // ================= INIT =================
  loadApplicationsLocal();
  setupSignatureDropzones();
  loadState();
  setDefaultApplicationDate();
  updateSheetsStatusUI();
  goToPage(0);
})();

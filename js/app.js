const STORAGE_KEY = 'perfume_rents_2027_owner_draft_v4';
// بصمة SHA-256 لكلمة مرور وضع المالك المحلي (تُستخدم فقط قبل ربط Supabase)
const OWNER_PIN_SHA256 = '5313e5bf17148de844ff74be3663d47c6e361ca469b30a36337701233c89a15e';

const DEFAULT_PAYMENTS = [
  { id: 1, branch: 'الغوطة', date: '2027-02-01', desc: 'تكملة إيجار شهر شباط', required: 500, achieved: 0, status: 'لم يبدأ', note: 'دفعة شباط 2027' },
  { id: 2, branch: 'الدبلان', date: '2027-02-10', desc: 'الدفعة الأخيرة من العقد السنوي', required: 2400, achieved: 0, status: 'لم يبدأ', note: 'نظام الدفع كل 3 أشهر' },
  { id: 3, branch: 'ترانس', date: '2027-02-26', desc: 'دفعة إيجار', required: 4000, achieved: 0, status: 'لم يبدأ', note: 'ضمن استحقاق شهر 2 (الإجمالي 6,900$)' },
  { id: 4, branch: 'الغوطة', date: '2027-03-01', desc: 'إيجار شهري (محاولة شهرية)', required: 0, achieved: 0, status: 'قيد التحقيق', note: 'أدخل المبلغ الشهري عند الاتفاق' },
  { id: 5, branch: 'الدبلان', date: '2027-05-10', desc: 'تجديد العقد + إيجار 3 أشهر', required: 2400, achieved: 0, status: 'لم يبدأ', note: 'ربع سنوي (شهر 5)' },
  { id: 6, branch: 'الحضارة', date: '2027-05-13', desc: 'تجديد العقد ودفع الإيجار السنوي', required: 9600, achieved: 0, status: 'لم يبدأ', note: 'الإيجار دون أي زيادة (ش5 = 12,000$)' },
  { id: 7, branch: 'الغوطة', date: '2027-06-01', desc: 'تجديد عقد المحل', required: 0, achieved: 0, status: 'قيد التحقيق', note: 'أدخل قيمة التجديد عند الاتفاق' },
  { id: 8, branch: 'الدبلان', date: '2027-08-10', desc: 'دفعة إيجار ربع سنوية (3 أشهر)', required: 2400, achieved: 0, status: 'لم يبدأ', note: 'استحقاق كل 3 أشهر' },
  { id: 9, branch: 'الدبلان', date: '2027-11-10', desc: 'دفعة إيجار ربع سنوية (3 أشهر)', required: 2400, achieved: 0, status: 'لم يبدأ', note: 'استحقاق كل 3 أشهر' },
  { id: 10, branch: 'ترانس', date: '2027-11-26', desc: 'تجديد العقد مع دفع الإيجار السنوي', required: 0, achieved: 0, status: 'قيد التحقيق', note: 'أدخل قيمة الإيجار السنوي عند التجديد' }
];

const BRANCH_INFO = {
  'ترانس': { freq: 'دفعة + تجديد سنوي', renewal: '2027-11-26', details: 'دفعة 4,000$ في 26/2/2027 وتجديد سنوي في 26/11/2027' },
  'الحضارة': { freq: 'سنوي (دون زيادة)', renewal: '2027-05-13', details: 'قيمة الإيجار السنوي 9,600$ دون أي زيادة' },
  'الدبلان': { freq: 'كل 3 أشهر', renewal: '2027-05-10', details: 'الدفعة الأخيرة 2,400$ في 10/2 وتجديد في 10/5 ثم كل 3 أشهر' },
  'الغوطة': { freq: 'شهري (قيد التعديل)', renewal: '2027-06-01', details: '500$ تكملة شباط في 1/2 ومحاولة تثبيت شهري من شهر 3' }
};

const MONTH_NAMES = [
  'يناير (ش1)', 'فبراير (ش2)', 'مارس (ش3)', 'أبريل (ش4)',
  'مايو (ش5)', 'يونيو (ش6)', 'يوليو (ش7)', 'أغسطس (ش8)',
  'سبتمبر (ش9)', 'أكتوبر (ش10)', 'نوفمبر (ش11)', 'ديسمبر (ش12)'
];

const sbCfg = window.SUPABASE_CONFIG || {};
const isSupabaseMode = Boolean(
  sbCfg.url && sbCfg.anonKey && typeof window.supabase !== 'undefined' && typeof window.supabase.createClient === 'function'
);
const supabaseClient = isSupabaseMode
  ? window.supabase.createClient(sbCfg.url.trim(), sbCfg.anonKey.trim())
  : null;

let officialPayments = JSON.parse(JSON.stringify(DEFAULT_PAYMENTS));
let payments = JSON.parse(JSON.stringify(DEFAULT_PAYMENTS));
let isEditMode = false;
let currentEditorEmail = '';
let monthlyChartInstance = null;

async function sha256Hex(str) {
  const buf = new TextEncoder().encode(str);
  const hash = await crypto.subtle.digest('SHA-256', buf);
  return Array.from(new Uint8Array(hash)).map(b => b.toString(16).padStart(2, '0')).join('');
}

function saveOwnerDraft() {
  if (!isEditMode || isSupabaseMode) return;
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(payments)); } catch (e) {}
}

function loadOwnerDraftIfExists() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch (e) {}
  return JSON.parse(JSON.stringify(officialPayments));
}

function showToast(msg, isError = false) {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.className = `fixed bottom-5 left-5 ${isError ? 'bg-rose-700' : 'bg-slate-900'} text-white text-xs sm:text-sm font-semibold px-4 py-2.5 rounded-lg shadow-lg opacity-100 transition-opacity duration-300 z-50`;
  clearTimeout(window._toastTimer);
  window._toastTimer = setTimeout(() => {
    t.classList.remove('opacity-100');
    t.classList.add('opacity-0');
  }, 3000);
}

function fmtMoney(n) {
  const val = Number(n) || 0;
  return '$' + val.toLocaleString('en-US', { maximumFractionDigits: 0 });
}

function fmtPct(ach, req) {
  if (!req || req <= 0) return '0.0%';
  return ((ach / req) * 100).toFixed(1) + '%';
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function statusBadgeClass(st) {
  if (st === 'تم التسديد') return 'bg-emerald-100 text-emerald-800 border-emerald-300';
  if (st === 'قيد التحقيق') return 'bg-amber-100 text-amber-800 border-amber-300';
  if (st === 'لم يبدأ') return 'bg-rose-100 text-rose-800 border-rose-300';
  return 'bg-slate-100 text-slate-600 border-slate-300';
}

function getMonthFromDate(dateStr) {
  if (!dateStr) return 0;
  const parts = String(dateStr).split('-');
  return parts.length >= 2 ? parseInt(parts[1], 10) || 0 : 0;
}

function normalizeRow(r) {
  return {
    id: Number(r.id),
    branch: String(r.branch || ''),
    date: String(r.date || ''),
    desc: String(r.desc || ''),
    required: Number(r.required) || 0,
    achieved: Number(r.achieved) || 0,
    status: String(r.status || 'لم يبدأ'),
    note: String(r.note || '')
  };
}

function applyModeUI() {
  const badge = document.getElementById('modeBadge');
  const subtitle = document.getElementById('modeSubtitle');
  const hint = document.getElementById('dataHint');
  const toggleBtn = document.getElementById('btnToggleOwner');
  const resetBtn = document.getElementById('btnReset');
  const footTrailing = document.getElementById('footTrailing');

  document.querySelectorAll('.edit-only').forEach(el => {
    el.classList.toggle('hidden', !isEditMode);
  });

  if (isEditMode && isSupabaseMode) {
    resetBtn.classList.add('hidden');
    badge.textContent = 'وضع المحرر (مباشر)';
    badge.className = 'text-[11px] font-bold bg-emerald-400 text-slate-900 px-2.5 py-0.5 rounded-full';
    subtitle.textContent = `مسجّل كـ ${currentEditorEmail} — كل تعديل يُحفظ مباشرةً ويظهر فوراً للمدير`;
    hint.textContent = 'متصل بقاعدة البيانات — الحفظ تلقائي وفوري';
    toggleBtn.textContent = 'تسجيل خروج';
    footTrailing.colSpan = 3;
  } else if (isEditMode) {
    badge.textContent = 'وضع المالك (محلي)';
    badge.className = 'text-[11px] font-bold bg-emerald-400 text-slate-900 px-2.5 py-0.5 rounded-full';
    subtitle.textContent = 'عدّل البيانات ثم اضغط «تنزيل JSON للنشر» واستبدل data/rents_2027.json على GitHub';
    hint.textContent = 'وضع التعديل المحلي — اربط Supabase للحفظ المباشر بدون رفع ملفات';
    toggleBtn.textContent = 'العودة للعرض فقط';
    footTrailing.colSpan = 3;
  } else {
    badge.textContent = 'وضع العرض فقط';
    badge.className = 'text-[11px] font-bold bg-amber-400 text-slate-900 px-2.5 py-0.5 rounded-full';
    subtitle.textContent = isSupabaseMode
      ? 'عرض مباشر للبيانات الرسمية من قاعدة البيانات (للقراءة فقط)'
      : 'عرض مباشر للبيانات الرسمية (للقراءة فقط — التعديل متاح للمحررين المصرّح لهم فقط)';
    hint.textContent = isSupabaseMode
      ? 'بيانات محدّثة مباشرةً (غير قابل للتعديل بدون حساب محرر)'
      : 'عرض للبيانات الرسمية المعتمدة فقط (غير قابل للتعديل)';
    toggleBtn.textContent = isSupabaseMode ? 'دخول المحرر' : 'وضع المالك';
    footTrailing.colSpan = 2;
  }
}

function renderAll() {
  applyModeUI();
  saveOwnerDraft();
  renderKPIs();
  renderPaymentsTable();
  renderMonthlyAnalysis();
  renderBranchCards();
}

function renderKPIs() {
  const totReq = payments.reduce((s, p) => s + (Number(p.required) || 0), 0);
  const totAch = payments.reduce((s, p) => s + (Number(p.achieved) || 0), 0);
  const totRem = totReq - totAch;
  const pct = totReq > 0 ? (totAch / totReq) * 100 : 0;

  document.getElementById('kpiRequired').textContent = fmtMoney(totReq);
  document.getElementById('kpiAchieved').textContent = fmtMoney(totAch);
  document.getElementById('kpiRemaining').textContent = fmtMoney(totRem);
  document.getElementById('kpiPercent').textContent = pct.toFixed(1) + '%';
  document.getElementById('kpiBar').style.width = Math.min(pct, 100) + '%';
}

function renderPaymentsTable() {
  const fBranch = document.getElementById('filterBranch').value;
  const fMonth = document.getElementById('filterMonth').value;
  const tbody = document.getElementById('paymentsBody');
  tbody.innerHTML = '';

  const filtered = payments.filter(p => {
    if (fBranch !== 'ALL' && p.branch !== fBranch) return false;
    if (fMonth !== 'ALL' && String(getMonthFromDate(p.date)) !== fMonth) return false;
    return true;
  });

  let sumReq = 0, sumAch = 0;

  filtered.forEach(p => {
    const req = Number(p.required) || 0;
    const ach = Number(p.achieved) || 0;
    const rem = req - ach;
    const pctNum = req > 0 ? Math.min((ach / req) * 100, 100) : 0;
    sumReq += req;
    sumAch += ach;

    const tr = document.createElement('tr');
    tr.className = 'hover:bg-slate-50 transition';

    if (!isEditMode) {
      tr.innerHTML = `
        <td class="p-2.5 border-l border-slate-200 font-bold text-[#1B365D]">${escapeHtml(p.branch)}</td>
        <td class="p-2.5 border-l border-slate-200 text-center whitespace-nowrap">${escapeHtml(p.date)}</td>
        <td class="p-2.5 border-l border-slate-200 min-w-[160px]">${escapeHtml(p.desc)}</td>
        <td class="p-2.5 border-l border-slate-200 font-bold whitespace-nowrap">${fmtMoney(req)}</td>
        <td class="p-2.5 border-l border-slate-200 font-bold text-emerald-700 whitespace-nowrap">${fmtMoney(ach)}</td>
        <td class="p-2.5 border-l border-slate-200 font-semibold whitespace-nowrap ${rem > 0 ? 'text-rose-600' : 'text-slate-500'}">${fmtMoney(rem)}</td>
        <td class="p-2.5 border-l border-slate-200 min-w-[90px]">
          <div class="text-xs font-bold text-slate-700">${fmtPct(ach, req)}</div>
          <div class="w-full bg-slate-200 h-1.5 rounded-full mt-1 overflow-hidden">
            <div class="bg-sky-600 h-1.5 rounded-full" style="width:${pctNum}%"></div>
          </div>
        </td>
        <td class="p-2.5 border-l border-slate-200 text-center whitespace-nowrap">
          <span class="text-xs font-bold border rounded-full px-2.5 py-0.5 ${statusBadgeClass(p.status)}">${escapeHtml(p.status)}</span>
        </td>
        <td class="p-2.5 border-l border-slate-200 min-w-[160px] text-slate-600">${escapeHtml(p.note)}</td>
      `;
    } else {
      tr.innerHTML = `
        <td class="p-1.5 border-l border-slate-200">
          <select data-id="${Number(p.id)}" data-field="branch" class="excel-cell w-full bg-transparent p-1 rounded font-semibold">
            ${['ترانس', 'الحضارة', 'الدبلان', 'الغوطة'].map(b => `<option value="${b}" ${p.branch === b ? 'selected' : ''}>${b}</option>`).join('')}
          </select>
        </td>
        <td class="p-1.5 border-l border-slate-200">
          <input type="date" data-id="${Number(p.id)}" data-field="date" value="${escapeHtml(p.date)}" class="excel-cell bg-transparent p-1 rounded text-center" />
        </td>
        <td class="p-1.5 border-l border-slate-200 min-w-[160px]">
          <input type="text" data-id="${Number(p.id)}" data-field="desc" value="${escapeHtml(p.desc)}" class="excel-cell w-full bg-transparent p-1 rounded" />
        </td>
        <td class="p-1.5 border-l border-slate-200 w-24">
          <input type="number" min="0" step="50" data-id="${Number(p.id)}" data-field="required" value="${req}" class="excel-cell w-full bg-white border border-slate-200 p-1 rounded text-left font-bold" />
        </td>
        <td class="p-1.5 border-l border-slate-200 w-24">
          <input type="number" min="0" step="50" data-id="${Number(p.id)}" data-field="achieved" value="${ach}" class="excel-cell w-full bg-white border border-slate-200 p-1 rounded text-left font-bold text-emerald-700" />
        </td>
        <td class="p-2 border-l border-slate-200 font-semibold ${rem > 0 ? 'text-rose-600' : 'text-slate-500'}">${fmtMoney(rem)}</td>
        <td class="p-2 border-l border-slate-200 min-w-[90px]">
          <div class="text-xs font-bold text-slate-700">${fmtPct(ach, req)}</div>
          <div class="w-full bg-slate-200 h-1.5 rounded-full mt-1 overflow-hidden">
            <div class="bg-sky-600 h-1.5 rounded-full" style="width:${pctNum}%"></div>
          </div>
        </td>
        <td class="p-1.5 border-l border-slate-200">
          <select data-id="${Number(p.id)}" data-field="status" class="text-xs font-bold border rounded-full px-2 py-1 ${statusBadgeClass(p.status)}">
            ${['لم يبدأ', 'قيد التحقيق', 'تم التسديد', 'لا يوجد استحقاق'].map(s => `<option value="${s}" ${p.status === s ? 'selected' : ''}>${s}</option>`).join('')}
          </select>
        </td>
        <td class="p-1.5 border-l border-slate-200 min-w-[160px]">
          <input type="text" data-id="${Number(p.id)}" data-field="note" value="${escapeHtml(p.note)}" class="excel-cell w-full bg-transparent p-1 rounded text-slate-600" />
        </td>
        <td class="p-1.5 text-center whitespace-nowrap">
          <button type="button" data-action="pay" data-id="${Number(p.id)}" class="bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold px-2.5 py-1 rounded-md shadow-sm cursor-pointer">
            تم التسديد
          </button>
          <button type="button" data-action="del" data-id="${Number(p.id)}" class="text-rose-500 hover:text-rose-700 text-xs font-bold px-1.5 py-1 cursor-pointer" title="حذف">
            ✕
          </button>
        </td>
      `;
    }
    tbody.appendChild(tr);
  });

  document.getElementById('footReq').textContent = fmtMoney(sumReq);
  document.getElementById('footAch').textContent = fmtMoney(sumAch);
  document.getElementById('footRem').textContent = fmtMoney(sumReq - sumAch);
  document.getElementById('footPct').textContent = fmtPct(sumAch, sumReq);
}

function renderMonthlyAnalysis() {
  const tbody = document.getElementById('monthlyBody');
  tbody.innerHTML = '';

  const reqArr = new Array(12).fill(0);
  const achArr = new Array(12).fill(0);
  const branchSets = Array.from({ length: 12 }, () => new Set());

  payments.forEach(p => {
    const m = getMonthFromDate(p.date);
    if (m >= 1 && m <= 12) {
      reqArr[m - 1] += Number(p.required) || 0;
      achArr[m - 1] += Number(p.achieved) || 0;
      branchSets[m - 1].add(p.branch);
    }
  });

  for (let i = 0; i < 12; i++) {
    const req = reqArr[i];
    const ach = achArr[i];
    const rem = req - ach;
    const pctNum = req > 0 ? Math.min((ach / req) * 100, 100) : 0;
    let status = 'لا يوجد استحقاق';
    if (req > 0) {
      if (ach >= req) status = 'تم التسديد';
      else if (ach > 0) status = 'قيد التحقيق';
      else status = 'لم يبدأ';
    }
    const branchesTxt = branchSets[i].size > 0 ? Array.from(branchSets[i]).join(' + ') : '—';

    const tr = document.createElement('tr');
    tr.className = i % 2 === 1 ? 'bg-slate-50' : '';
    tr.innerHTML = `
      <td class="p-2.5 font-bold text-[#1B365D]">${MONTH_NAMES[i]}</td>
      <td class="p-2.5 text-slate-600">${escapeHtml(branchesTxt)}</td>
      <td class="p-2.5 font-bold">${fmtMoney(req)}</td>
      <td class="p-2.5 font-bold text-emerald-700">${fmtMoney(ach)}</td>
      <td class="p-2.5 font-semibold ${rem > 0 ? 'text-rose-600' : 'text-slate-500'}">${fmtMoney(rem)}</td>
      <td class="p-2.5 min-w-[110px]">
        <div class="flex items-center gap-2">
          <span class="font-bold text-xs w-12">${fmtPct(ach, req)}</span>
          <div class="flex-1 bg-slate-200 h-2 rounded-full overflow-hidden">
            <div class="bg-sky-600 h-2 rounded-full" style="width:${pctNum}%"></div>
          </div>
        </div>
      </td>
      <td class="p-2.5 text-center">
        <span class="text-xs font-bold border rounded-full px-2.5 py-0.5 ${statusBadgeClass(status)}">${status}</span>
      </td>
    `;
    tbody.appendChild(tr);
  }

  if (typeof Chart === 'undefined') return;
  const ctx = document.getElementById('monthlyChart').getContext('2d');
  if (monthlyChartInstance) monthlyChartInstance.destroy();
  monthlyChartInstance = new Chart(ctx, {
    type: 'bar',
    data: {
      labels: MONTH_NAMES,
      datasets: [
        { label: 'المطلوب ($)', data: reqArr, backgroundColor: '#1B365D', borderRadius: 4 },
        { label: 'المحقق ($)', data: achArr, backgroundColor: '#10b981', borderRadius: 4 }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { position: 'bottom' } },
      scales: { y: { beginAtZero: true } }
    }
  });
}

function renderBranchCards() {
  const container = document.getElementById('branchCards');
  container.innerHTML = '';

  Object.keys(BRANCH_INFO).forEach(bName => {
    const info = BRANCH_INFO[bName];
    const bRows = payments.filter(p => p.branch === bName);
    const req = bRows.reduce((s, p) => s + (Number(p.required) || 0), 0);
    const ach = bRows.reduce((s, p) => s + (Number(p.achieved) || 0), 0);
    const rem = req - ach;
    const pct = req > 0 ? Math.min((ach / req) * 100, 100) : 0;

    const card = document.createElement('div');
    card.className = 'bg-white rounded-xl border border-slate-200 p-4 shadow-sm space-y-3';
    card.innerHTML = `
      <div class="flex items-center justify-between">
        <h3 class="text-lg font-extrabold text-[#1B365D]">فرع ${escapeHtml(bName)}</h3>
        <span class="text-xs font-bold bg-sky-100 text-sky-800 px-2.5 py-1 rounded-full">${escapeHtml(info.freq)}</span>
      </div>
      <p class="text-xs text-slate-500">${escapeHtml(info.details)}</p>
      <div class="grid grid-cols-3 gap-2 bg-slate-50 p-3 rounded-lg text-center">
        <div>
          <div class="text-[11px] text-slate-500">المطلوب</div>
          <div class="text-sm font-extrabold text-[#1B365D]">${fmtMoney(req)}</div>
        </div>
        <div>
          <div class="text-[11px] text-slate-500">المحقق</div>
          <div class="text-sm font-extrabold text-emerald-600">${fmtMoney(ach)}</div>
        </div>
        <div>
          <div class="text-[11px] text-slate-500">المتبقي</div>
          <div class="text-sm font-extrabold text-rose-600">${fmtMoney(rem)}</div>
        </div>
      </div>
      <div>
        <div class="flex justify-between text-xs font-bold mb-1">
          <span>نسبة التحقيق</span>
          <span>${fmtPct(ach, req)}</span>
        </div>
        <div class="w-full bg-slate-200 h-2.5 rounded-full overflow-hidden">
          <div class="bg-emerald-500 h-2.5 rounded-full transition-all duration-300" style="width:${pct}%"></div>
        </div>
      </div>
      <div class="text-[11px] text-slate-400">تاريخ التجديد القادم: <span class="font-bold text-slate-600">${escapeHtml(info.renewal)}</span></div>
    `;
    container.appendChild(card);
  });
}

async function persistRowUpdate(row) {
  if (!isSupabaseMode) {
    renderAll();
    showToast('تم حفظ التعديل مؤقتاً — اضغط تنزيل JSON للنشر على GitHub');
    return;
  }
  const { error } = await supabaseClient
    .from('rents_2027')
    .update({
      branch: row.branch,
      date: row.date,
      desc: row.desc,
      required: row.required,
      achieved: row.achieved,
      status: row.status,
      note: row.note
    })
    .eq('id', row.id);

  if (error) {
    showToast('تعذّر الحفظ في قاعدة البيانات: ' + error.message, true);
    await loadPaymentsFromSource();
    renderAll();
    return;
  }
  officialPayments = JSON.parse(JSON.stringify(payments));
  renderAll();
  showToast('تم الحفظ مباشرةً — يظهر التحديث الآن للمدير');
}

document.getElementById('paymentsBody').addEventListener('change', async (e) => {
  if (!isEditMode) return;
  const el = e.target;
  const id = Number(el.dataset.id);
  const field = el.dataset.field;
  if (!id || !field) return;
  const row = payments.find(p => Number(p.id) === id);
  if (!row) return;

  if (field === 'required' || field === 'achieved') {
    row[field] = Math.max(0, Number(el.value) || 0);
    if (row.required > 0 && row.achieved >= row.required) row.status = 'تم التسديد';
    else if (row.achieved > 0) row.status = 'قيد التحقيق';
  } else {
    row[field] = el.value;
  }
  await persistRowUpdate(row);
});

document.getElementById('paymentsBody').addEventListener('click', async (e) => {
  if (!isEditMode) return;
  const btn = e.target.closest('button');
  if (!btn) return;
  const id = Number(btn.dataset.id);
  const action = btn.dataset.action;
  const idx = payments.findIndex(p => Number(p.id) === id);
  if (idx === -1) return;

  if (action === 'pay') {
    payments[idx].achieved = payments[idx].required;
    payments[idx].status = 'تم التسديد';
    await persistRowUpdate(payments[idx]);
  } else if (action === 'del') {
    const targetId = payments[idx].id;
    if (isSupabaseMode) {
      const { error } = await supabaseClient.from('rents_2027').delete().eq('id', targetId);
      if (error) {
        showToast('تعذّر حذف الصف: ' + error.message, true);
        return;
      }
      payments.splice(idx, 1);
      officialPayments = JSON.parse(JSON.stringify(payments));
      renderAll();
      showToast('تم حذف الصف من قاعدة البيانات');
    } else {
      payments.splice(idx, 1);
      renderAll();
      showToast('تم حذف الصف');
    }
  }
});

document.getElementById('filterBranch').addEventListener('change', renderPaymentsTable);
document.getElementById('filterMonth').addEventListener('change', renderPaymentsTable);

document.querySelectorAll('.tab-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    const target = btn.dataset.tab;
    document.querySelectorAll('.tab-btn').forEach(b => {
      b.className = 'tab-btn px-4 py-2 rounded-t-lg text-sm font-bold bg-white text-slate-600 hover:bg-slate-200 border border-slate-200 cursor-pointer';
    });
    btn.className = 'tab-btn px-4 py-2 rounded-t-lg text-sm font-bold bg-[#1B365D] text-white shadow-sm cursor-pointer';
    document.querySelectorAll('.tab-panel').forEach(p => p.classList.add('hidden'));
    document.getElementById('tab-' + target).classList.remove('hidden');
    if (target === 'monthly') renderMonthlyAnalysis();
  });
});

function setupModalFields() {
  const sbFields = document.getElementById('supabaseAuthFields');
  const localFields = document.getElementById('localPinFields');
  const title = document.getElementById('loginModalTitle');
  const desc = document.getElementById('loginModalDesc');

  if (isSupabaseMode) {
    sbFields.classList.remove('hidden');
    localFields.classList.add('hidden');
    title.textContent = 'دخول المحرر (حساب Supabase)';
    desc.textContent = 'سجّل دخولك بالبريد الإلكتروني وكلمة المرور المصرّح بهما لتعديل البيانات مباشرةً.';
  } else {
    sbFields.classList.add('hidden');
    localFields.classList.remove('hidden');
    title.textContent = 'دخول وضع المالك (التعديل)';
    desc.textContent = 'أدخل كلمة مرور وضع المالك لفتح أدوات التعديل وتنزيل ملف rents_2027.json المحدّث للنشر على GitHub.';
  }
}

document.getElementById('btnToggleOwner').addEventListener('click', async () => {
  if (isEditMode) {
    if (isSupabaseMode) {
      await supabaseClient.auth.signOut();
      currentEditorEmail = '';
    }
    isEditMode = false;
    payments = JSON.parse(JSON.stringify(officialPayments));
    renderAll();
    showToast(isSupabaseMode ? 'تم تسجيل الخروج — وضع العرض فقط' : 'تم الرجوع إلى وضع العرض فقط');
    return;
  }
  setupModalFields();
  const modal = document.getElementById('ownerModal');
  document.getElementById('ownerPinError').classList.add('hidden');
  document.getElementById('ownerPinInput').value = '';
  document.getElementById('authPasswordInput').value = '';
  modal.classList.remove('hidden');
  modal.classList.add('flex');
  setTimeout(() => {
    document.getElementById(isSupabaseMode ? 'authEmailInput' : 'ownerPinInput').focus();
  }, 40);
});

document.getElementById('cancelOwner').addEventListener('click', () => {
  const modal = document.getElementById('ownerModal');
  modal.classList.add('hidden');
  modal.classList.remove('flex');
});

async function checkEditorRole(user) {
  if (!user || !isSupabaseMode) return false;
  const { data, error } = await supabaseClient
    .from('app_editors')
    .select('user_id')
    .eq('user_id', user.id)
    .maybeSingle();
  return !error && Boolean(data && data.user_id);
}

async function submitLogin() {
  const errEl = document.getElementById('ownerPinError');
  errEl.classList.add('hidden');

  if (isSupabaseMode) {
    const email = document.getElementById('authEmailInput').value.trim();
    const password = document.getElementById('authPasswordInput').value;
    if (!email || !password) {
      errEl.textContent = 'أدخل البريد الإلكتروني وكلمة المرور';
      errEl.classList.remove('hidden');
      return;
    }
    const { data, error } = await supabaseClient.auth.signInWithPassword({ email, password });
    if (error || !data.user) {
      errEl.textContent = 'بيانات الدخول غير صحيحة';
      errEl.classList.remove('hidden');
      return;
    }
    const canEdit = await checkEditorRole(data.user);
    if (!canEdit) {
      await supabaseClient.auth.signOut();
      errEl.textContent = 'هذا الحساب للعرض فقط — لم تُضَف له صلاحية التحرير في app_editors';
      errEl.classList.remove('hidden');
      return;
    }
    isEditMode = true;
    currentEditorEmail = data.user.email || email;
    const modal = document.getElementById('ownerModal');
    modal.classList.add('hidden');
    modal.classList.remove('flex');
    renderAll();
    showToast('تم تسجيل الدخول — التعديلات تُحفظ مباشرةً');
    return;
  }

  const raw = document.getElementById('ownerPinInput').value.trim();
  const digest = await sha256Hex(raw);
  if (digest === OWNER_PIN_SHA256) {
    isEditMode = true;
    payments = loadOwnerDraftIfExists();
    const modal = document.getElementById('ownerModal');
    modal.classList.add('hidden');
    modal.classList.remove('flex');
    renderAll();
    showToast('تم فتح وضع المالك للتعديل');
  } else {
    errEl.textContent = 'كلمة المرور غير صحيحة';
    errEl.classList.remove('hidden');
  }
}

document.getElementById('confirmOwner').addEventListener('click', submitLogin);
document.getElementById('ownerPinInput').addEventListener('keydown', (e) => { if (e.key === 'Enter') submitLogin(); });
document.getElementById('authPasswordInput').addEventListener('keydown', (e) => { if (e.key === 'Enter') submitLogin(); });

document.getElementById('btnAddRow').addEventListener('click', async () => {
  if (!isEditMode) return;
  const newRow = { branch: 'الغوطة', date: '2027-03-01', desc: 'دفعة جديدة', required: 0, achieved: 0, status: 'لم يبدأ', note: '' };

  if (isSupabaseMode) {
    const { data, error } = await supabaseClient
      .from('rents_2027')
      .insert([newRow])
      .select()
      .single();
    if (error || !data) {
      showToast('تعذّرت إضافة الصف: ' + (error ? error.message : ''), true);
      return;
    }
    payments.push(normalizeRow(data));
    officialPayments = JSON.parse(JSON.stringify(payments));
  } else {
    const nextId = payments.reduce((m, p) => Math.max(m, Number(p.id) || 0), 0) + 1;
    payments.push({ id: nextId, ...newRow });
  }
  document.getElementById('filterBranch').value = 'ALL';
  document.getElementById('filterMonth').value = 'ALL';
  renderAll();
  showToast('تمت إضافة صف جديد في نهاية الجدول');
});

document.getElementById('btnExportJson').addEventListener('click', () => {
  if (!isEditMode) return;
  const blob = new Blob([JSON.stringify(payments, null, 2) + '\n'], { type: 'application/json;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'rents_2027.json';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  showToast(isSupabaseMode ? 'تم تنزيل نسخة احتياطية JSON' : 'تم تنزيل rents_2027.json — استبدل به data/rents_2027.json في GitHub');
});

document.getElementById('btnExportCsv').addEventListener('click', () => {
  const headers = ['الفرع', 'تاريخ الاستحقاق', 'البيان', 'المطلوب ($)', 'المحقق ($)', 'المتبقي ($)', 'نسبة التحقيق', 'الحالة', 'ملاحظات'];
  const rows = payments.map(p => [
    p.branch, p.date, p.desc, p.required, p.achieved,
    (Number(p.required) || 0) - (Number(p.achieved) || 0),
    fmtPct(p.achieved, p.required), p.status, p.note
  ]);
  const csv = '\uFEFF' + [headers, ...rows].map(r => r.map(v => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'perfume_rents_2027.csv';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  showToast('تم تصدير ملف CSV بنجاح');
});

document.getElementById('btnReset').addEventListener('click', () => {
  if (!isEditMode || isSupabaseMode) return;
  const m = document.getElementById('resetModal');
  m.classList.remove('hidden');
  m.classList.add('flex');
});
document.getElementById('cancelReset').addEventListener('click', () => {
  const m = document.getElementById('resetModal');
  m.classList.add('hidden');
  m.classList.remove('flex');
});
document.getElementById('confirmReset').addEventListener('click', () => {
  try { localStorage.removeItem(STORAGE_KEY); } catch (e) {}
  payments = JSON.parse(JSON.stringify(officialPayments));
  const m = document.getElementById('resetModal');
  m.classList.add('hidden');
  m.classList.remove('flex');
  renderAll();
  showToast('تمت استعادة البيانات الرسمية المنشورة');
});

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    document.getElementById('ownerModal').classList.add('hidden');
    document.getElementById('ownerModal').classList.remove('flex');
    document.getElementById('resetModal').classList.add('hidden');
    document.getElementById('resetModal').classList.remove('flex');
  }
});

async function loadPaymentsFromSource() {
  if (isSupabaseMode) {
    const { data, error } = await supabaseClient
      .from('rents_2027')
      .select('id, branch, date, desc, required, achieved, status, note')
      .order('date', { ascending: true })
      .order('id', { ascending: true });
    if (!error && Array.isArray(data)) {
      officialPayments = data.map(normalizeRow);
      payments = JSON.parse(JSON.stringify(officialPayments));
      return;
    }
    showToast('تعذّر جلب البيانات من Supabase — جارٍ عرض النسخة الاحتياطية', true);
  }
  try {
    const res = await fetch('./data/rents_2027.json?v=' + Date.now(), { cache: 'no-store' });
    if (res.ok) {
      const jsonData = await res.json();
      if (Array.isArray(jsonData) && jsonData.length > 0) officialPayments = jsonData.map(normalizeRow);
    }
  } catch (e) {}
  payments = JSON.parse(JSON.stringify(officialPayments));
}

async function initApp() {
  await loadPaymentsFromSource();
  if (isSupabaseMode) {
    const { data: { session } } = await supabaseClient.auth.getSession();
    if (session && session.user && await checkEditorRole(session.user)) {
      isEditMode = true;
      currentEditorEmail = session.user.email || '';
    }
  }
  renderAll();
}
initApp();
const STORAGE_KEY = 'perfume_rents_2027_owner_draft_v4';
// بصمة SHA-256 لكلمة مرور وضع المالك المحلي (تُستخدم فقط قبل ربط Supabase)
const OWNER_PIN_SHA256 = '5313e5bf17148de844ff74be3663d47c6e361ca469b30a36337701233c89a15e';

const DEFAULT_PAYMENTS = [
  { id: 1, branch: 'الغوطة', date: '2027-02-01', desc: 'تكملة إيجار شهر شباط', required: 500, achieved: 0, status: 'لم يبدأ', note: 'دفعة شباط 2027' },
  { id: 2, branch: 'الدبلان', date: '2027-02-10', desc: 'الدفعة الأخيرة من العقد السنوي', required: 2400, achieved: 0, status: 'لم يبدأ', note: 'نظام الدفع كل 3 أشهر' },
  { id: 3, branch: 'ترانس', date: '2027-02-26', desc: 'دفعة إيجار', required: 4000, achieved: 0, status: 'لم يبدأ', note: 'ضمن استحقاق شهر 2 (الإجمالي 6,900$)' },
  { id: 4, branch: 'الغوطة', date: '2027-03-01', desc: 'إيجار شهري (محاولة شهرية)', required: 0, achieved: 0, status: 'قيد التحقيق', note: 'أدخل المبلغ الشهري عند الاتفاق' },
  { id: 5, branch: 'الدبلان', date: '2027-05-10', desc: 'تجديد العقد + إيجار 3 أشهر', required: 2400, achieved: 0, status: 'لم يبدأ', note: 'ربع سنوي (شهر 5)' },
  { id: 6, branch: 'الحضارة', date: '2027-05-13', desc: 'تجديد العقد ودفع الإيجار السنوي', required: 9600, achieved: 0, status: 'لم يبدأ', note: 'الإيجار دون أي زيادة (ش5 = 12,000$)' },
  { id: 7, branch: 'الغوطة', date: '2027-06-01', desc: 'تجديد عقد المحل', required: 0, achieved: 0, status: 'قيد التحقيق', note: 'أدخل قيمة التجديد عند الاتفاق' },
  { id: 8, branch: 'الدبلان', date: '2027-08-10', desc: 'دفعة إيجار ربع سنوية (3 أشهر)', required: 2400, achieved: 0, status: 'لم يبدأ', note: 'استحقاق كل 3 أشهر' },
  { id: 9, branch: 'الدبلان', date: '2027-11-10', desc: 'دفعة إيجار ربع سنوية (3 أشهر)', required: 2400, achieved: 0, status: 'لم يبدأ', note: 'استحقاق كل 3 أشهر' },
  { id: 10, branch: 'ترانس', date: '2027-11-26', desc: 'تجديد العقد مع دفع الإيجار السنوي', required: 0, achieved: 0, status: 'قيد التحقيق', note: 'أدخل قيمة الإيجار السنوي عند التجديد' }
];

const BRANCH_INFO = {
  'ترانس': { freq: 'دفعة + تجديد سنوي', renewal: '2027-11-26', details: 'دفعة 4,000$ في 26/2/2027 وتجديد سنوي في 26/11/2027' },
  'الحضارة': { freq: 'سنوي (دون زيادة)', renewal: '2027-05-13', details: 'قيمة الإيجار السنوي 9,600$ دون أي زيادة' },
  'الدبلان': { freq: 'كل 3 أشهر', renewal: '2027-05-10', details: 'الدفعة الأخيرة 2,400$ في 10/2 وتجديد في 10/5 ثم كل 3 أشهر' },
  'الغوطة': { freq: 'شهري (قيد التعديل)', renewal: '2027-06-01', details: '500$ تكملة شباط في 1/2 ومحاولة تثبيت شهري من شهر 3' }
};

const MONTH_NAMES = [
  'يناير (ش1)', 'فبراير (ش2)', 'مارس (ش3)', 'أبريل (ش4)',
  'مايو (ش5)', 'يونيو (ش6)', 'يوليو (ش7)', 'أغسطس (ش8)',
  'سبتمبر (ش9)', 'أكتوبر (ش10)', 'نوفمبر (ش11)', 'ديسمبر (ش12)'
];

const sbCfg = window.SUPABASE_CONFIG || {};
const isSupabaseMode = Boolean(
  sbCfg.url && sbCfg.anonKey && typeof window.supabase !== 'undefined' && typeof window.supabase.createClient === 'function'
);
const supabaseClient = isSupabaseMode
  ? window.supabase.createClient(sbCfg.url.trim(), sbCfg.anonKey.trim())
  : null;

let officialPayments = JSON.parse(JSON.stringify(DEFAULT_PAYMENTS));
let payments = JSON.parse(JSON.stringify(DEFAULT_PAYMENTS));
let isEditMode = false;
let currentEditorEmail = '';
let monthlyChartInstance = null;

async function sha256Hex(str) {
  const buf = new TextEncoder().encode(str);
  const hash = await crypto.subtle.digest('SHA-256', buf);
  return Array.from(new Uint8Array(hash)).map(b => b.toString(16).padStart(2, '0')).join('');
}

function saveOwnerDraft() {
  if (!isEditMode || isSupabaseMode) return;
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(payments)); } catch (e) {}
}

function loadOwnerDraftIfExists() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch (e) {}
  return JSON.parse(JSON.stringify(officialPayments));
}

function showToast(msg, isError = false) {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.className = `fixed bottom-5 left-5 ${isError ? 'bg-rose-700' : 'bg-slate-900'} text-white text-xs sm:text-sm font-semibold px-4 py-2.5 rounded-lg shadow-lg opacity-100 transition-opacity duration-300 z-50`;
  clearTimeout(window._toastTimer);
  window._toastTimer = setTimeout(() => {
    t.classList.remove('opacity-100');
    t.classList.add('opacity-0');
  }, 3000);
}

function fmtMoney(n) {
  const val = Number(n) || 0;
  return '$' + val.toLocaleString('en-US', { maximumFractionDigits: 0 });
}

function fmtPct(ach, req) {
  if (!req || req <= 0) return '0.0%';
  return ((ach / req) * 100).toFixed(1) + '%';
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function statusBadgeClass(st) {
  if (st === 'تم التسديد') return 'bg-emerald-100 text-emerald-800 border-emerald-300';
  if (st === 'قيد التحقيق') return 'bg-amber-100 text-amber-800 border-amber-300';
  if (st === 'لم يبدأ') return 'bg-rose-100 text-rose-800 border-rose-300';
  return 'bg-slate-100 text-slate-600 border-slate-300';
}

function getMonthFromDate(dateStr) {
  if (!dateStr) return 0;
  const parts = String(dateStr).split('-');
  return parts.length >= 2 ? parseInt(parts[1], 10) || 0 : 0;
}

function normalizeRow(r) {
  return {
    id: Number(r.id),
    branch: String(r.branch || ''),
    date: String(r.date || ''),
    desc: String(r.desc || ''),
    required: Number(r.required) || 0,
    achieved: Number(r.achieved) || 0,
    status: String(r.status || 'لم يبدأ'),
    note: String(r.note || '')
  };
}

function applyModeUI() {
  const badge = document.getElementById('modeBadge');
  const subtitle = document.getElementById('modeSubtitle');
  const hint = document.getElementById('dataHint');
  const toggleBtn = document.getElementById('btnToggleOwner');
  const resetBtn = document.getElementById('btnReset');
  const footTrailing = document.getElementById('footTrailing');

  document.querySelectorAll('.edit-only').forEach(el => {
    el.classList.toggle('hidden', !isEditMode);
  });

  if (isEditMode && isSupabaseMode) {
    resetBtn.classList.add('hidden');
    badge.textContent = 'وضع المحرر (مباشر)';
    badge.className = 'text-[11px] font-bold bg-emerald-400 text-slate-900 px-2.5 py-0.5 rounded-full';
    subtitle.textContent = `مسجّل كـ ${currentEditorEmail} — كل تعديل يُحفظ مباشرةً ويظهر فوراً للمدير`;
    hint.textContent = 'متصل بقاعدة البيانات — الحفظ تلقائي وفوري';
    toggleBtn.textContent = 'تسجيل خروج';
    footTrailing.colSpan = 3;
  } else if (isEditMode) {
    badge.textContent = 'وضع المالك (محلي)';
    badge.className = 'text-[11px] font-bold bg-emerald-400 text-slate-900 px-2.5 py-0.5 rounded-full';
    subtitle.textContent = 'عدّل البيانات ثم اضغط «تنزيل JSON للنشر» واستبدل data/rents_2027.json على GitHub';
    hint.textContent = 'وضع التعديل المحلي — اربط Supabase للحفظ المباشر بدون رفع ملفات';
    toggleBtn.textContent = 'العودة للعرض فقط';
    footTrailing.colSpan = 3;
  } else {
    badge.textContent = 'وضع العرض فقط';
    badge.className = 'text-[11px] font-bold bg-amber-400 text-slate-900 px-2.5 py-0.5 rounded-full';
    subtitle.textContent = isSupabaseMode
      ? 'عرض مباشر للبيانات الرسمية من قاعدة البيانات (للقراءة فقط)'
      : 'عرض مباشر للبيانات الرسمية (للقراءة فقط — التعديل متاح للمحررين المصرّح لهم فقط)';
    hint.textContent = isSupabaseMode
      ? 'بيانات محدّثة مباشرةً (غير قابل للتعديل بدون حساب محرر)'
      : 'عرض للبيانات الرسمية المعتمدة فقط (غير قابل للتعديل)';
    toggleBtn.textContent = isSupabaseMode ? 'دخول المحرر' : 'وضع المالك';
    footTrailing.colSpan = 2;
  }
}

function renderAll() {
  applyModeUI();
  saveOwnerDraft();
  renderKPIs();
  renderPaymentsTable();
  renderMonthlyAnalysis();
  renderBranchCards();
}

function renderKPIs() {
  const totReq = payments.reduce((s, p) => s + (Number(p.required) || 0), 0);
  const totAch = payments.reduce((s, p) => s + (Number(p.achieved) || 0), 0);
  const totRem = totReq - totAch;
  const pct = totReq > 0 ? (totAch / totReq) * 100 : 0;

  document.getElementById('kpiRequired').textContent = fmtMoney(totReq);
  document.getElementById('kpiAchieved').textContent = fmtMoney(totAch);
  document.getElementById('kpiRemaining').textContent = fmtMoney(totRem);
  document.getElementById('kpiPercent').textContent = pct.toFixed(1) + '%';
  document.getElementById('kpiBar').style.width = Math.min(pct, 100) + '%';
}

function renderPaymentsTable() {
  const fBranch = document.getElementById('filterBranch').value;
  const fMonth = document.getElementById('filterMonth').value;
  const tbody = document.getElementById('paymentsBody');
  tbody.innerHTML = '';

  const filtered = payments.filter(p => {
    if (fBranch !== 'ALL' && p.branch !== fBranch) return false;
    if (fMonth !== 'ALL' && String(getMonthFromDate(p.date)) !== fMonth) return false;
    return true;
  });

  let sumReq = 0, sumAch = 0;

  filtered.forEach(p => {
    const req = Number(p.required) || 0;
    const ach = Number(p.achieved) || 0;
    const rem = req - ach;
    const pctNum = req > 0 ? Math.min((ach / req) * 100, 100) : 0;
    sumReq += req;
    sumAch += ach;

    const tr = document.createElement('tr');
    tr.className = 'hover:bg-slate-50 transition';

    if (!isEditMode) {
      tr.innerHTML = `
        <td class="p-2.5 border-l border-slate-200 font-bold text-[#1B365D]">${escapeHtml(p.branch)}</td>
        <td class="p-2.5 border-l border-slate-200 text-center whitespace-nowrap">${escapeHtml(p.date)}</td>
        <td class="p-2.5 border-l border-slate-200 min-w-[160px]">${escapeHtml(p.desc)}</td>
        <td class="p-2.5 border-l border-slate-200 font-bold whitespace-nowrap">${fmtMoney(req)}</td>
        <td class="p-2.5 border-l border-slate-200 font-bold text-emerald-700 whitespace-nowrap">${fmtMoney(ach)}</td>
        <td class="p-2.5 border-l border-slate-200 font-semibold whitespace-nowrap ${rem > 0 ? 'text-rose-600' : 'text-slate-500'}">${fmtMoney(rem)}</td>
        <td class="p-2.5 border-l border-slate-200 min-w-[90px]">
          <div class="text-xs font-bold text-slate-700">${fmtPct(ach, req)}</div>
          <div class="w-full bg-slate-200 h-1.5 rounded-full mt-1 overflow-hidden">
            <div class="bg-sky-600 h-1.5 rounded-full" style="width:${pctNum}%"></div>
          </div>
        </td>
        <td class="p-2.5 border-l border-slate-200 text-center whitespace-nowrap">
          <span class="text-xs font-bold border rounded-full px-2.5 py-0.5 ${statusBadgeClass(p.status)}">${escapeHtml(p.status)}</span>
        </td>
        <td class="p-2.5 border-l border-slate-200 min-w-[160px] text-slate-600">${escapeHtml(p.note)}</td>
      `;
    } else {
      tr.innerHTML = `
        <td class="p-1.5 border-l border-slate-200">
          <select data-id="${Number(p.id)}" data-field="branch" class="excel-cell w-full bg-transparent p-1 rounded font-semibold">
            ${['ترانس', 'الحضارة', 'الدبلان', 'الغوطة'].map(b => `<option value="${b}" ${p.branch === b ? 'selected' : ''}>${b}</option>`).join('')}
          </select>
        </td>
        <td class="p-1.5 border-l border-slate-200">
          <input type="date" data-id="${Number(p.id)}" data-field="date" value="${escapeHtml(p.date)}" class="excel-cell bg-transparent p-1 rounded text-center" />
        </td>
        <td class="p-1.5 border-l border-slate-200 min-w-[160px]">
          <input type="text" data-id="${Number(p.id)}" data-field="desc" value="${escapeHtml(p.desc)}" class="excel-cell w-full bg-transparent p-1 rounded" />
        </td>
        <td class="p-1.5 border-l border-slate-200 w-24">
          <input type="number" min="0" step="50" data-id="${Number(p.id)}" data-field="required" value="${req}" class="excel-cell w-full bg-white border border-slate-200 p-1 rounded text-left font-bold" />
        </td>
        <td class="p-1.5 border-l border-slate-200 w-24">
          <input type="number" min="0" step="50" data-id="${Number(p.id)}" data-field="achieved" value="${ach}" class="excel-cell w-full bg-white border border-slate-200 p-1 rounded text-left font-bold text-emerald-700" />
        </td>
        <td class="p-2 border-l border-slate-200 font-semibold ${rem > 0 ? 'text-rose-600' : 'text-slate-500'}">${fmtMoney(rem)}</td>
        <td class="p-2 border-l border-slate-200 min-w-[90px]">
          <div class="text-xs font-bold text-slate-700">${fmtPct(ach, req)}</div>
          <div class="w-full bg-slate-200 h-1.5 rounded-full mt-1 overflow-hidden">
            <div class="bg-sky-600 h-1.5 rounded-full" style="width:${pctNum}%"></div>
          </div>
        </td>
        <td class="p-1.5 border-l border-slate-200">
          <select data-id="${Number(p.id)}" data-field="status" class="text-xs font-bold border rounded-full px-2 py-1 ${statusBadgeClass(p.status)}">
            ${['لم يبدأ', 'قيد التحقيق', 'تم التسديد', 'لا يوجد استحقاق'].map(s => `<option value="${s}" ${p.status === s ? 'selected' : ''}>${s}</option>`).join('')}
          </select>
        </td>
        <td class="p-1.5 border-l border-slate-200 min-w-[160px]">
          <input type="text" data-id="${Number(p.id)}" data-field="note" value="${escapeHtml(p.note)}" class="excel-cell w-full bg-transparent p-1 rounded text-slate-600" />
        </td>
        <td class="p-1.5 text-center whitespace-nowrap">
          <button type="button" data-action="pay" data-id="${Number(p.id)}" class="bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold px-2.5 py-1 rounded-md shadow-sm cursor-pointer">
            تم التسديد
          </button>
          <button type="button" data-action="del" data-id="${Number(p.id)}" class="text-rose-500 hover:text-rose-700 text-xs font-bold px-1.5 py-1 cursor-pointer" title="حذف">
            ✕
          </button>
        </td>
      `;
    }
    tbody.appendChild(tr);
  });

  document.getElementById('footReq').textContent = fmtMoney(sumReq);
  document.getElementById('footAch').textContent = fmtMoney(sumAch);
  document.getElementById('footRem').textContent = fmtMoney(sumReq - sumAch);
  document.getElementById('footPct').textContent = fmtPct(sumAch, sumReq);
}

function renderMonthlyAnalysis() {
  const tbody = document.getElementById('monthlyBody');
  tbody.innerHTML = '';

  const reqArr = new Array(12).fill(0);
  const achArr = new Array(12).fill(0);
  const branchSets = Array.from({ length: 12 }, () => new Set());

  payments.forEach(p => {
    const m = getMonthFromDate(p.date);
    if (m >= 1 && m <= 12) {
      reqArr[m - 1] += Number(p.required) || 0;
      achArr[m - 1] += Number(p.achieved) || 0;
      branchSets[m - 1].add(p.branch);
    }
  });

  for (let i = 0; i < 12; i++) {
    const req = reqArr[i];
    const ach = achArr[i];
    const rem = req - ach;
    const pctNum = req > 0 ? Math.min((ach / req) * 100, 100) : 0;
    let status = 'لا يوجد استحقاق';
    if (req > 0) {
      if (ach >= req) status = 'تم التسديد';
      else if (ach > 0) status = 'قيد التحقيق';
      else status = 'لم يبدأ';
    }
    const branchesTxt = branchSets[i].size > 0 ? Array.from(branchSets[i]).join(' + ') : '—';

    const tr = document.createElement('tr');
    tr.className = i % 2 === 1 ? 'bg-slate-50' : '';
    tr.innerHTML = `
      <td class="p-2.5 font-bold text-[#1B365D]">${MONTH_NAMES[i]}</td>
      <td class="p-2.5 text-slate-600">${escapeHtml(branchesTxt)}</td>
      <td class="p-2.5 font-bold">${fmtMoney(req)}</td>
      <td class="p-2.5 font-bold text-emerald-700">${fmtMoney(ach)}</td>
      <td class="p-2.5 font-semibold ${rem > 0 ? 'text-rose-600' : 'text-slate-500'}">${fmtMoney(rem)}</td>
      <td class="p-2.5 min-w-[110px]">
        <div class="flex items-center gap-2">
          <span class="font-bold text-xs w-12">${fmtPct(ach, req)}</span>
          <div class="flex-1 bg-slate-200 h-2 rounded-full overflow-hidden">
            <div class="bg-sky-600 h-2 rounded-full" style="width:${pctNum}%"></div>
          </div>
        </div>
      </td>
      <td class="p-2.5 text-center">
        <span class="text-xs font-bold border rounded-full px-2.5 py-0.5 ${statusBadgeClass(status)}">${status}</span>
      </td>
    `;
    tbody.appendChild(tr);
  }

  if (typeof Chart === 'undefined') return;
  const ctx = document.getElementById('monthlyChart').getContext('2d');
  if (monthlyChartInstance) monthlyChartInstance.destroy();
  monthlyChartInstance = new Chart(ctx, {
    type: 'bar',
    data: {
      labels: MONTH_NAMES,
      datasets: [
        { label: 'المطلوب ($)', data: reqArr, backgroundColor: '#1B365D', borderRadius: 4 },
        { label: 'المحقق ($)', data: achArr, backgroundColor: '#10b981', borderRadius: 4 }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { position: 'bottom' } },
      scales: { y: { beginAtZero: true } }
    }
  });
}

function renderBranchCards() {
  const container = document.getElementById('branchCards');
  container.innerHTML = '';

  Object.keys(BRANCH_INFO).forEach(bName => {
    const info = BRANCH_INFO[bName];
    const bRows = payments.filter(p => p.branch === bName);
    const req = bRows.reduce((s, p) => s + (Number(p.required) || 0), 0);
    const ach = bRows.reduce((s, p) => s + (Number(p.achieved) || 0), 0);
    const rem = req - ach;
    const pct = req > 0 ? Math.min((ach / req) * 100, 100) : 0;

    const card = document.createElement('div');
    card.className = 'bg-white rounded-xl border border-slate-200 p-4 shadow-sm space-y-3';
    card.innerHTML = `
      <div class="flex items-center justify-between">
        <h3 class="text-lg font-extrabold text-[#1B365D]">فرع ${escapeHtml(bName)}</h3>
        <span class="text-xs font-bold bg-sky-100 text-sky-800 px-2.5 py-1 rounded-full">${escapeHtml(info.freq)}</span>
      </div>
      <p class="text-xs text-slate-500">${escapeHtml(info.details)}</p>
      <div class="grid grid-cols-3 gap-2 bg-slate-50 p-3 rounded-lg text-center">
        <div>
          <div class="text-[11px] text-slate-500">المطلوب</div>
          <div class="text-sm font-extrabold text-[#1B365D]">${fmtMoney(req)}</div>
        </div>
        <div>
          <div class="text-[11px] text-slate-500">المحقق</div>
          <div class="text-sm font-extrabold text-emerald-600">${fmtMoney(ach)}</div>
        </div>
        <div>
          <div class="text-[11px] text-slate-500">المتبقي</div>
          <div class="text-sm font-extrabold text-rose-600">${fmtMoney(rem)}</div>
        </div>
      </div>
      <div>
        <div class="flex justify-between text-xs font-bold mb-1">
          <span>نسبة التحقيق</span>
          <span>${fmtPct(ach, req)}</span>
        </div>
        <div class="w-full bg-slate-200 h-2.5 rounded-full overflow-hidden">
          <div class="bg-emerald-500 h-2.5 rounded-full transition-all duration-300" style="width:${pct}%"></div>
        </div>
      </div>
      <div class="text-[11px] text-slate-400">تاريخ التجديد القادم: <span class="font-bold text-slate-600">${escapeHtml(info.renewal)}</span></div>
    `;
    container.appendChild(card);
  });
}

async function persistRowUpdate(row) {
  if (!isSupabaseMode) {
    renderAll();
    showToast('تم حفظ التعديل مؤقتاً — اضغط تنزيل JSON للنشر على GitHub');
    return;
  }
  const { error } = await supabaseClient
    .from('rents_2027')
    .update({
      branch: row.branch,
      date: row.date,
      desc: row.desc,
      required: row.required,
      achieved: row.achieved,
      status: row.status,
      note: row.note
    })
    .eq('id', row.id);

  if (error) {
    showToast('تعذّر الحفظ في قاعدة البيانات: ' + error.message, true);
    await loadPaymentsFromSource();
    renderAll();
    return;
  }
  officialPayments = JSON.parse(JSON.stringify(payments));
  renderAll();
  showToast('تم الحفظ مباشرةً — يظهر التحديث الآن للمدير');
}

document.getElementById('paymentsBody').addEventListener('change', async (e) => {
  if (!isEditMode) return;
  const el = e.target;
  const id = Number(el.dataset.id);
  const field = el.dataset.field;
  if (!id || !field) return;
  const row = payments.find(p => Number(p.id) === id);
  if (!row) return;

  if (field === 'required' || field === 'achieved') {
    row[field] = Math.max(0, Number(el.value) || 0);
    if (row.required > 0 && row.achieved >= row.required) row.status = 'تم التسديد';
    else if (row.achieved > 0) row.status = 'قيد التحقيق';
  } else {
    row[field] = el.value;
  }
  await persistRowUpdate(row);
});

document.getElementById('paymentsBody').addEventListener('click', async (e) => {
  if (!isEditMode) return;
  const btn = e.target.closest('button');
  if (!btn) return;
  const id = Number(btn.dataset.id);
  const action = btn.dataset.action;
  const idx = payments.findIndex(p => Number(p.id) === id);
  if (idx === -1) return;

  if (action === 'pay') {
    payments[idx].achieved = payments[idx].required;
    payments[idx].status = 'تم التسديد';
    await persistRowUpdate(payments[idx]);
  } else if (action === 'del') {
    const targetId = payments[idx].id;
    if (isSupabaseMode) {
      const { error } = await supabaseClient.from('rents_2027').delete().eq('id', targetId);
      if (error) {
        showToast('تعذّر حذف الصف: ' + error.message, true);
        return;
      }
      payments.splice(idx, 1);
      officialPayments = JSON.parse(JSON.stringify(payments));
      renderAll();
      showToast('تم حذف الصف من قاعدة البيانات');
    } else {
      payments.splice(idx, 1);
      renderAll();
      showToast('تم حذف الصف');
    }
  }
});

document.getElementById('filterBranch').addEventListener('change', renderPaymentsTable);
document.getElementById('filterMonth').addEventListener('change', renderPaymentsTable);

document.querySelectorAll('.tab-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    const target = btn.dataset.tab;
    document.querySelectorAll('.tab-btn').forEach(b => {
      b.className = 'tab-btn px-4 py-2 rounded-t-lg text-sm font-bold bg-white text-slate-600 hover:bg-slate-200 border border-slate-200 cursor-pointer';
    });
    btn.className = 'tab-btn px-4 py-2 rounded-t-lg text-sm font-bold bg-[#1B365D] text-white shadow-sm cursor-pointer';
    document.querySelectorAll('.tab-panel').forEach(p => p.classList.add('hidden'));
    document.getElementById('tab-' + target).classList.remove('hidden');
    if (target === 'monthly') renderMonthlyAnalysis();
  });
});

function setupModalFields() {
  const sbFields = document.getElementById('supabaseAuthFields');
  const localFields = document.getElementById('localPinFields');
  const title = document.getElementById('loginModalTitle');
  const desc = document.getElementById('loginModalDesc');

  if (isSupabaseMode) {
    sbFields.classList.remove('hidden');
    localFields.classList.add('hidden');
    title.textContent = 'دخول المحرر (حساب Supabase)';
    desc.textContent = 'سجّل دخولك بالبريد الإلكتروني وكلمة المرور المصرّح بهما لتعديل البيانات مباشرةً.';
  } else {
    sbFields.classList.add('hidden');
    localFields.classList.remove('hidden');
    title.textContent = 'دخول وضع المالك (التعديل)';
    desc.textContent = 'أدخل كلمة مرور وضع المالك لفتح أدوات التعديل وتنزيل ملف rents_2027.json المحدّث للنشر على GitHub.';
  }
}

document.getElementById('btnToggleOwner').addEventListener('click', async () => {
  if (isEditMode) {
    if (isSupabaseMode) {
      await supabaseClient.auth.signOut();
      currentEditorEmail = '';
    }
    isEditMode = false;
    payments = JSON.parse(JSON.stringify(officialPayments));
    renderAll();
    showToast(isSupabaseMode ? 'تم تسجيل الخروج — وضع العرض فقط' : 'تم الرجوع إلى وضع العرض فقط');
    return;
  }
  setupModalFields();
  const modal = document.getElementById('ownerModal');
  document.getElementById('ownerPinError').classList.add('hidden');
  document.getElementById('ownerPinInput').value = '';
  document.getElementById('authPasswordInput').value = '';
  modal.classList.remove('hidden');
  modal.classList.add('flex');
  setTimeout(() => {
    document.getElementById(isSupabaseMode ? 'authEmailInput' : 'ownerPinInput').focus();
  }, 40);
});

document.getElementById('cancelOwner').addEventListener('click', () => {
  const modal = document.getElementById('ownerModal');
  modal.classList.add('hidden');
  modal.classList.remove('flex');
});

async function checkEditorRole(user) {
  if (!user || !isSupabaseMode) return false;
  const { data, error } = await supabaseClient
    .from('app_editors')
    .select('user_id')
    .eq('user_id', user.id)
    .maybeSingle();
  return !error && Boolean(data && data.user_id);
}

async function submitLogin() {
  const errEl = document.getElementById('ownerPinError');
  errEl.classList.add('hidden');

  if (isSupabaseMode) {
    const email = document.getElementById('authEmailInput').value.trim();
    const password = document.getElementById('authPasswordInput').value;
    if (!email || !password) {
      errEl.textContent = 'أدخل البريد الإلكتروني وكلمة المرور';
      errEl.classList.remove('hidden');
      return;
    }
    const { data, error } = await supabaseClient.auth.signInWithPassword({ email, password });
    if (error || !data.user) {
      errEl.textContent = 'بيانات الدخول غير صحيحة';
      errEl.classList.remove('hidden');
      return;
    }
    const canEdit = await checkEditorRole(data.user);
    if (!canEdit) {
      await supabaseClient.auth.signOut();
      errEl.textContent = 'هذا الحساب للعرض فقط — لم تُضَف له صلاحية التحرير في app_editors';
      errEl.classList.remove('hidden');
      return;
    }
    isEditMode = true;
    currentEditorEmail = data.user.email || email;
    const modal = document.getElementById('ownerModal');
    modal.classList.add('hidden');
    modal.classList.remove('flex');
    renderAll();
    showToast('تم تسجيل الدخول — التعديلات تُحفظ مباشرةً');
    return;
  }

  const raw = document.getElementById('ownerPinInput').value.trim();
  const digest = await sha256Hex(raw);
  if (digest === OWNER_PIN_SHA256) {
    isEditMode = true;
    payments = loadOwnerDraftIfExists();
    const modal = document.getElementById('ownerModal');
    modal.classList.add('hidden');
    modal.classList.remove('flex');
    renderAll();
    showToast('تم فتح وضع المالك للتعديل');
  } else {
    errEl.textContent = 'كلمة المرور غير صحيحة';
    errEl.classList.remove('hidden');
  }
}

document.getElementById('confirmOwner').addEventListener('click', submitLogin);
document.getElementById('ownerPinInput').addEventListener('keydown', (e) => { if (e.key === 'Enter') submitLogin(); });
document.getElementById('authPasswordInput').addEventListener('keydown', (e) => { if (e.key === 'Enter') submitLogin(); });

document.getElementById('btnAddRow').addEventListener('click', async () => {
  if (!isEditMode) return;
  const newRow = { branch: 'الغوطة', date: '2027-03-01', desc: 'دفعة جديدة', required: 0, achieved: 0, status: 'لم يبدأ', note: '' };

  if (isSupabaseMode) {
    const { data, error } = await supabaseClient
      .from('rents_2027')
      .insert([newRow])
      .select()
      .single();
    if (error || !data) {
      showToast('تعذّرت إضافة الصف: ' + (error ? error.message : ''), true);
      return;
    }
    payments.push(normalizeRow(data));
    officialPayments = JSON.parse(JSON.stringify(payments));
  } else {
    const nextId = payments.reduce((m, p) => Math.max(m, Number(p.id) || 0), 0) + 1;
    payments.push({ id: nextId, ...newRow });
  }
  document.getElementById('filterBranch').value = 'ALL';
  document.getElementById('filterMonth').value = 'ALL';
  renderAll();
  showToast('تمت إضافة صف جديد في نهاية الجدول');
});

document.getElementById('btnExportJson').addEventListener('click', () => {
  if (!isEditMode) return;
  const blob = new Blob([JSON.stringify(payments, null, 2) + '\n'], { type: 'application/json;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'rents_2027.json';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  showToast(isSupabaseMode ? 'تم تنزيل نسخة احتياطية JSON' : 'تم تنزيل rents_2027.json — استبدل به data/rents_2027.json في GitHub');
});

document.getElementById('btnExportCsv').addEventListener('click', () => {
  const headers = ['الفرع', 'تاريخ الاستحقاق', 'البيان', 'المطلوب ($)', 'المحقق ($)', 'المتبقي ($)', 'نسبة التحقيق', 'الحالة', 'ملاحظات'];
  const rows = payments.map(p => [
    p.branch, p.date, p.desc, p.required, p.achieved,
    (Number(p.required) || 0) - (Number(p.achieved) || 0),
    fmtPct(p.achieved, p.required), p.status, p.note
  ]);
  const csv = '\uFEFF' + [headers, ...rows].map(r => r.map(v => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'perfume_rents_2027.csv';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  showToast('تم تصدير ملف CSV بنجاح');
});

document.getElementById('btnReset').addEventListener('click', () => {
  if (!isEditMode || isSupabaseMode) return;
  const m = document.getElementById('resetModal');
  m.classList.remove('hidden');
  m.classList.add('flex');
});
document.getElementById('cancelReset').addEventListener('click', () => {
  const m = document.getElementById('resetModal');
  m.classList.add('hidden');
  m.classList.remove('flex');
});
document.getElementById('confirmReset').addEventListener('click', () => {
  try { localStorage.removeItem(STORAGE_KEY); } catch (e) {}
  payments = JSON.parse(JSON.stringify(officialPayments));
  const m = document.getElementById('resetModal');
  m.classList.add('hidden');
  m.classList.remove('flex');
  renderAll();
  showToast('تمت استعادة البيانات الرسمية المنشورة');
});

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    document.getElementById('ownerModal').classList.add('hidden');
    document.getElementById('ownerModal').classList.remove('flex');
    document.getElementById('resetModal').classList.add('hidden');
    document.getElementById('resetModal').classList.remove('flex');
  }
});

async function loadPaymentsFromSource() {
  if (isSupabaseMode) {
    const { data, error } = await supabaseClient
      .from('rents_2027')
      .select('id, branch, date, desc, required, achieved, status, note')
      .order('date', { ascending: true })
      .order('id', { ascending: true });
    if (!error && Array.isArray(data)) {
      officialPayments = data.map(normalizeRow);
      payments = JSON.parse(JSON.stringify(officialPayments));
      return;
    }
    showToast('تعذّر جلب البيانات من Supabase — جارٍ عرض النسخة الاحتياطية', true);
  }
  try {
    const res = await fetch('./data/rents_2027.json?v=' + Date.now(), { cache: 'no-store' });
    if (res.ok) {
      const jsonData = await res.json();
      if (Array.isArray(jsonData) && jsonData.length > 0) officialPayments = jsonData.map(normalizeRow);
    }
  } catch (e) {}
  payments = JSON.parse(JSON.stringify(officialPayments));
}

async function initApp() {
  await loadPaymentsFromSource();
  if (isSupabaseMode) {
    const { data: { session } } = await supabaseClient.auth.getSession();
    if (session && session.user && await checkEditorRole(session.user)) {
      isEditMode = true;
      currentEditorEmail = session.user.email || '';
    }
  }
  renderAll();
}
initApp();

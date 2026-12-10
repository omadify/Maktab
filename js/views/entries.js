// Achievement Submission, Split-Panel Review Center (Desktop + Mobile Sheet) & Criteria Explorer V6
import {
  IND, IMAP, SEC, DISCIPLINE_RULES, DEFAULT_SCORING_CONFIG,
  CERT_LEVELS, INTL_CERT_LEVELS, CEFR_CERT_LEVELS, CERT_INDICATOR_IDS,
  isHomeroomTeacher, isIndicatorAllowedForUser, extractHomeroomClass,
  calcAuthoritativePts, exportScoringConfig, applyScoringConfig,
  resetScoringConfig, buildHandwrittenPresetConfig, getTotalMaxPoints
} from '../config.js';
import { api, validateProofFile, computeFileHash, compressProofImage } from '../api.js';
import { icon } from '../icons.js';
import { $, $$, esc, toast, badgeStatus, emptyStateHtml, formatDateUz, avatarHtml, openDetailDrawer, closeModal, getTodayTashkent } from '../ui.js';
import { syncLiquidPills } from '../motion.js';

function defaultAcademicYear() {
  const [y, m] = getTodayTashkent().split('-').map(Number);
  return m >= 9 ? `${y}-${y + 1}` : `${y - 1}-${y}`;
}

let revState = { status: 'pending', search: '', ind: 'all', selectedId: null };
let critState = { sec: 'all', search: '', editing: false, saving: false };
let draftForm = { ind: '', type: '', certLevel: 'B', qty: 1, selectedClasses: [], academicYear: '', quarter: '1-chorak', date: '', descr: '', file: null, fileHash: null, previewUrl: null };

export function resetEntriesViewState() {
  if (draftForm.previewUrl) URL.revokeObjectURL(draftForm.previewUrl);
  revState = { status: 'pending', search: '', ind: 'all', selectedId: null };
  critState = { sec: 'all', search: '', editing: false, saving: false };
  draftForm = { ind: '', type: '', certLevel: 'B', qty: 1, selectedClasses: [], academicYear: '', quarter: '1-chorak', date: '', descr: '', file: null, fileHash: null, previewUrl: null };
}

function getAllSchoolClasses(users) {
  const set = new Set();
  for (const u of (users || [])) {
    const cls = extractHomeroomClass(u.subject);
    if (cls) set.add(cls);
  }
  const list = Array.from(set);
  list.sort((a, b) => {
    const na = parseInt(a, 10) || 0;
    const nb = parseInt(b, 10) || 0;
    return na !== nb ? na - nb : a.localeCompare(b);
  });
  return list.length ? list : ['5-A', '6-A', '7-A', '8-A', '9-A', '10-A', '11-A'];
}

/* ==========================================================================
   1. YUTUQ QO'SHISH (Achievement Submission)
   ========================================================================== */
export function renderAddEntry(el, ctx) {
  if (ctx.me.role !== 'teacher') {
    el.innerHTML = `<div class="card">${emptyStateHtml({ iconName: 'shield', title: 'Faqat pedagoglar uchun', desc: 'Mas’ul baholovchilar va rahbariyat faqat tekshiruvchi hisoblanadi, reytingga ball kiritmaydi.' })}</div>`;
    return;
  }
  const today = getTodayTashkent();
  if (!draftForm.date) draftForm.date = today;
  if (!draftForm.academicYear) draftForm.academicYear = defaultAcademicYear();
  const curAcYear = defaultAcademicYear();
  const baseStartYear = parseInt(curAcYear, 10) || 2026;
  const acYearOpts = [baseStartYear - 1, baseStartYear, baseStartYear + 1].map(y => `${y}-${y + 1}`);

  el.innerHTML = `
    <div class="stack-v">
      <div class="page-header">
        <div>
          <h1 class="page-title">Yangi yutuq kiritish</h1>
          <p class="page-desc">26-AF buyruq mezonlari asosida tasdiqlovchi hujjat bilan ariza yuborish.</p>
        </div>
        <div class="page-actions">
          <button type="button" class="btn btn-secondary" id="add-crit-link">${icon('book-open', 15)} Mezonlarni ko‘rish</button>
        </div>
      </div>

      <div class="grid-asymmetric">
        <div class="card">
          <form id="af" class="stack-v" style="gap:16px">
            <div class="field">
              <label for="ai">1. Baholash mezoni (Indikator)</label>
              <select id="ai" class="input" required>
                <option value="">— Mezonni tanlang —</option>
                ${['A', 'B', 'C'].map(secKey => `
                  <optgroup label="${secKey}-bo‘lim: ${esc(SEC[secKey][0])} (maks ${SEC[secKey][1]} ball)">
                    ${IND.filter(i => i.sec === secKey && isIndicatorAllowedForUser(i.id, ctx.me)).map(i => `
                      <option value="${i.id}" ${String(draftForm.ind) === String(i.id) ? 'selected' : ''}>${i.id}. ${esc(i.name)} (${i.max != null ? `maks: ${i.max} ball` : 'cheklanmagan'})</option>
                    `).join('')}
                  </optgroup>
                `).join('')}
              </select>
            </div>

            <div id="at-wrap" style="display:none" class="stack-v field-reveal">
              <div class="field">
                <label for="at">2. Yutuq turi va darajasi</label>
                <select id="at" class="input" required></select>
              </div>
              <div id="cert-opts-wrap" style="display:none" class="field cert-opts-panel field-reveal">
                <label for="cert-level" id="cert-level-lbl">Sertifikat darajasi</label>
                <select id="cert-level" class="input"></select>
              </div>
              <div id="adoc" class="form-alert info"></div>
            </div>

            <div id="ind18-term-wrap" class="grid-2 field-reveal" style="display:none">
              <div class="field">
                <label for="ind18-year">O‘quv yili</label>
                <select id="ind18-year" class="input">
                  ${acYearOpts.map(y => `<option value="${esc(y)}" ${draftForm.academicYear === y ? 'selected' : ''}>${esc(y)}</option>`).join('')}
                </select>
              </div>
              <div class="field">
                <label for="ind18-quarter">Chorak</label>
                <select id="ind18-quarter" class="input">
                  ${['1-chorak', '2-chorak', '3-chorak', '4-chorak'].map(q => `<option value="${esc(q)}" ${draftForm.quarter === q ? 'selected' : ''}>${esc(q)}</option>`).join('')}
                </select>
              </div>
            </div>

            <div class="grid-2">
              <div class="field" id="qty-field">
                <label for="aq">3. Soni (o‘quvchi yoki sinflar soni)</label>
                <input id="aq" class="input" type="number" min="1" max="50" value="${esc(draftForm.qty)}" required>
              </div>
              <div class="field" id="ind18-class-wrap" style="display:none">
                <label>3. Qaysi sinf(lar) bo‘yicha</label>
                <div id="ind18-class-chips" style="display:flex;flex-wrap:wrap;gap:6px"></div>
                <div style="display:flex;gap:6px;margin-top:6px">
                  <input id="ind18-custom-cls" class="input" type="text" placeholder="Masalan: 10-B" style="flex:1;min-height:34px;font-size:12.5px">
                  <button type="button" class="btn btn-secondary btn-sm" id="ind18-add-cls">+ Qo‘shish</button>
                </div>
              </div>
              <div class="field" id="date-field">
                <label for="adt">4. Yutuq sanasi</label>
                <input id="adt" class="input" type="date" value="${esc(draftForm.date)}" required>
              </div>
            </div>

            <div id="pts-preview-box" class="field-reveal" style="display:none;padding:13px 15px;border-radius:12px;background:var(--primary-soft);border:1px solid var(--primary-border);align-items:center;justify-content:space-between">
              <span style="font-size:13px;font-weight:500;color:var(--text-2)">Hisoblanadigan ball (server tekshiradi)</span>
              <span id="pts-preview" style="font-size:17px;font-weight:700;color:var(--primary)"></span>
            </div>

            <div class="field">
              <label for="ad">5. Batafsil tavsif</label>
              <textarea id="ad" class="input" rows="3" placeholder="Masalan: 10-A sinf o‘quvchisi Anvarov Bobur IELTS 7.5 sertifikatini oldi (sertifikat raqami, sana)…" required>${esc(draftForm.descr)}</textarea>
            </div>

            <div class="field">
              <label>6. Tasdiqlovchi hujjat (PDF, JPG, PNG — 15 MB gacha)</label>
              <div class="dropzone" id="af-dropzone" tabindex="0" role="button" aria-label="Hujjat faylini tanlash">
                <input id="af-file" type="file" accept=".pdf,.jpg,.jpeg,.png" style="display:none">
                <div id="af-dz-body" style="display:flex;flex-direction:column;align-items:center;gap:6px">
                  <div class="kpi-icon primary">${icon('upload-cloud', 18)}</div>
                  <div style="font-size:13.5px;font-weight:500;color:var(--text)">Faylni shu yerga tashlang yoki tanlash uchun bosing</div>
                  <div style="font-size:12px;color:var(--text-muted)">Format va hajm serverdan oldin tekshiriladi</div>
                </div>
              </div>
              <div id="af-file-preview" style="display:none;margin-top:8px;padding:10px 12px;border-radius:10px;border:1px solid var(--border);background:var(--surface-soft);align-items:center;justify-content:space-between;gap:10px"></div>
            </div>

            <div id="af-err" class="form-alert error" style="display:none" role="alert">
              ${icon('alert-circle', 16)}<span id="af-err-txt"></span>
            </div>

            <div style="display:flex;gap:10px;flex-wrap:wrap;padding-top:4px">
              <button class="btn btn-primary" type="submit" id="sub-btn">${icon('check-circle', 16)} Tasdiqlashga yuborish</button>
              <button class="btn btn-secondary" type="button" id="cancel-add-btn">Bekor qilish</button>
            </div>
          </form>
        </div>

        <div class="card" style="height:fit-content">
          <div class="card-header"><div><h3 class="card-title">Yuborish qoidalari</h3><p class="card-subtitle">Xavfsiz va tez tasdiqlash bo‘yicha eslatma</p></div></div>
          <div style="display:flex;flex-direction:column;gap:12px;font-size:13px;color:var(--text-2)">
            <div style="display:flex;gap:10px;align-items:flex-start"><span style="color:var(--primary)">${icon('check-circle', 16)}</span><span>Ballar 26-AF buyruq limitlariga muvofiq serverda avtomatik hisoblanadi.</span></div>
            <div style="display:flex;gap:10px;align-items:flex-start"><span style="color:var(--primary)">${icon('paperclip', 16)}</span><span>Faqat haqiqiy PDF, JPG yoki PNG skanlar qabul qilinadi.</span></div>
            <div style="display:flex;gap:10px;align-items:flex-start"><span style="color:var(--primary)">${icon('clock', 16)}</span><span>Mas’ul ekspert tasdiqlaganidan so‘ng ball reytingga qo‘shiladi.</span></div>
          </div>
        </div>
      </div>
    </div>
  `;

  $('#add-crit-link').onclick = () => ctx.navigate('criteria');
  $('#cancel-add-btn').onclick = () => {
    if (draftForm.previewUrl) URL.revokeObjectURL(draftForm.previewUrl);
    draftForm = { ind: '', type: '', certLevel: 'B', qty: 1, selectedClasses: [], academicYear: defaultAcademicYear(), quarter: '1-chorak', date: today, descr: '', file: null, fileHash: null, previewUrl: null };
    ctx.setDirtyForm(false);
    ctx.navigate('my_results');
  };

  const dz = $('#af-dropzone');
  const fileInp = $('#af-file');
  const previewBox = $('#af-file-preview');

  function renderFilePreview() {
    const f = draftForm.file;
    if (!f) {
      previewBox.style.display = 'none';
      dz.style.display = 'block';
      return;
    }
    dz.style.display = 'none';
    previewBox.style.display = 'flex';
    const sizeLabel = f.size >= 1024 * 1024 ? `${(f.size / (1024 * 1024)).toFixed(2)} MB` : `${Math.round(f.size / 1024)} KB`;
    previewBox.innerHTML = `
      <div style="display:flex;align-items:center;gap:10px;min-width:0">
        ${draftForm.previewUrl
          ? `<img src="${draftForm.previewUrl}" alt="Yuklangan rasm" style="width:44px;height:44px;object-fit:cover;border-radius:8px;border:1px solid var(--border)">`
          : `<div class="kpi-icon primary">${icon('file-text', 17)}</div>`}
        <div style="min-width:0">
          <div style="font-size:13px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(f.name)}</div>
          <div style="font-size:11.5px;color:var(--text-muted)">${sizeLabel}${f.type?.startsWith('image/') ? ' · Yuklashda avtomatik siqiladi' : (f.size > 5 * 1024 * 1024 ? ' · Katta PDF siqilmaydi (JPG/PNG tavsiya etiladi)' : '')}</div>
        </div>
      </div>
      <div style="display:flex;gap:6px">
        <button type="button" class="btn btn-secondary btn-sm" id="af-replace">Almashtirish</button>
        <button type="button" class="btn btn-danger btn-sm" id="af-remove">${icon('trash-2', 14)}</button>
      </div>
    `;
    $('#af-replace').onclick = () => fileInp.click();
    $('#af-remove').onclick = () => {
      if (draftForm.previewUrl) URL.revokeObjectURL(draftForm.previewUrl);
      draftForm.file = null;
      draftForm.fileHash = null;
      draftForm.previewUrl = null;
      fileInp.value = '';
      renderFilePreview();
    };
  }

  async function handleFileSelect(f) {
    if (!f) return;
    try {
      await validateProofFile(f);
      const fileHash = await computeFileHash(f);
      const dup = await api.checkDuplicateProof(fileHash);
      if (dup?.duplicate) {
        throw new Error('Bu tasdiqlovchi hujjat avval yuklangan (dublikat fayl).');
      }
      if (draftForm.previewUrl) URL.revokeObjectURL(draftForm.previewUrl);
      draftForm.file = f;
      draftForm.fileHash = fileHash;
      draftForm.previewUrl = f.type.startsWith('image/') ? URL.createObjectURL(f) : null;
      renderFilePreview();
      ctx.setDirtyForm(true);
    } catch (err) {
      toast(err.message, 'error');
      fileInp.value = '';
    }
  }

  dz.onclick = () => fileInp.click();
  dz.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fileInp.click(); } };
  dz.ondragover = e => { e.preventDefault(); dz.classList.add('dragover'); };
  dz.ondragleave = () => dz.classList.remove('dragover');
  dz.ondrop = e => { e.preventDefault(); dz.classList.remove('dragover'); if (e.dataTransfer.files?.length) handleFileSelect(e.dataTransfer.files[0]); };
  fileInp.onchange = () => handleFileSelect(fileInp.files[0]);

  function isTeacherCert(id) {
    return id === 3 || id === 4;
  }

  function isStudentCert(id) {
    return id === 15 || id === 21;
  }

  function isStandardCertBase(base) {
    return /^(Xalqaro sertifikat|Ingliz tili \(CEFR|Milliy sertifikat)/.test(String(base || ''));
  }

  function getCustomCertTypes(ind) {
    if (!ind) return [];
    return ind.types.filter(t => !isStandardCertBase(t[0]));
  }

  function formatCertTypeName(id, base, lvl) {
    if (!CERT_INDICATOR_IDS.has(id) || !isStandardCertBase(base)) return base;
    if (isStudentCert(id) && base.startsWith('Xalqaro')) return base;
    if (base.startsWith('Ingliz tili (CEFR') || id === 21) return `${base} — ${lvl}`;
    return `${base} (${lvl})`;
  }

  function resolveCertTypeName(id) {
    const base = $('#at').value;
    const lvl = $('#cert-level').value || 'B';
    return formatCertTypeName(id, base, lvl);
  }

  function syncCertSubFields() {
    const id = Number($('#ai').value);
    const ind = IMAP[id];
    const base = $('#at').value;
    const wrap = $('#cert-opts-wrap');
    const levelSel = $('#cert-level');
    const levelLbl = $('#cert-level-lbl');

    if (!ind || !CERT_INDICATOR_IDS.has(id) || !isStandardCertBase(base) || (isStudentCert(id) && base.startsWith('Xalqaro'))) {
      wrap.style.display = 'none';
      updatePts();
      return;
    }

    const isCefr = base.startsWith('Ingliz tili (CEFR');
    const isIntl = base.startsWith('Xalqaro');
    const levels = isCefr ? CEFR_CERT_LEVELS : (isIntl ? INTL_CERT_LEVELS : CERT_LEVELS);
    const fallback = isCefr ? 'B2' : (isIntl ? 'C1' : 'B');
    const cur = levels.includes(draftForm.certLevel) ? draftForm.certLevel : fallback;
    draftForm.certLevel = cur;
    levelLbl.textContent = isCefr
      ? 'Ingliz tili (CEFR) darajasi (B1–C1)'
      : (isIntl ? 'Sertifikat darajasi (Xalqaro)' : 'Sertifikat darajasi (Milliy)');
    levelSel.innerHTML = levels.map(lv => {
      const tName = formatCertTypeName(id, base, lv);
      const pts = calcAuthoritativePts(id, tName, 1);
      return `<option value="${esc(lv)}" ${cur === lv ? 'selected' : ''}>${esc(lv)} — +${pts ?? 0} ball</option>`;
    }).join('');
    wrap.style.display = 'flex';
    updatePts();
  }

  function syncTypeAndPreview() {
    const id = Number($('#ai').value);
    const ind = IMAP[id];
    draftForm.ind = $('#ai').value;
    if (!ind) {
      $('#at-wrap').style.display = 'none';
      $('#cert-opts-wrap').style.display = 'none';
      $('#pts-preview-box').style.display = 'none';
      return;
    }
    $('#at-wrap').style.display = 'flex';
    if (isTeacherCert(id)) {
      const customOpts = getCustomCertTypes(ind).map(t => [t[0], `${t[0]} — +${t[1]} ball`]);
      const baseOpts = [
        ['Xalqaro sertifikat', 'Xalqaro sertifikat (daraja bo‘yicha)'],
        ['Ingliz tili (CEFR)', 'Ingliz tili (CEFR: B1–C1)'],
        ['Milliy sertifikat', 'Milliy sertifikat (C — A+ daraja)'],
        ...customOpts
      ];
      const isCustom = customOpts.some(o => o[0] === draftForm.type);
      const curBase = isCustom
        ? draftForm.type
        : (draftForm.type.startsWith('Milliy')
          ? 'Milliy sertifikat'
          : (draftForm.type.startsWith('Ingliz tili') ? 'Ingliz tili (CEFR)' : 'Xalqaro sertifikat'));
      $('#at').innerHTML = baseOpts.map(([val, lbl]) => `<option value="${esc(val)}" ${curBase === val ? 'selected' : ''}>${esc(lbl)}</option>`).join('');
    } else if (id === 15) {
      const xPts = calcAuthoritativePts(15, 'Xalqaro sertifikat', 1) ?? 2;
      const customOpts = getCustomCertTypes(ind).map(t => [t[0], `${t[0]} — +${t[1]} ball`]);
      const baseOpts = [
        ['Xalqaro sertifikat', `Xalqaro sertifikat — +${xPts} ball`],
        ['Ingliz tili (CEFR)', 'Ingliz tili (CEFR: B1–C1)'],
        ['Milliy sertifikat', 'Milliy sertifikat (C — A+ daraja)'],
        ...customOpts
      ];
      const isCustom = customOpts.some(o => o[0] === draftForm.type);
      const curBase = isCustom
        ? draftForm.type
        : (draftForm.type.startsWith('Milliy')
          ? 'Milliy sertifikat'
          : (draftForm.type.startsWith('Ingliz tili') ? 'Ingliz tili (CEFR)' : 'Xalqaro sertifikat'));
      $('#at').innerHTML = baseOpts.map(([val, lbl]) => `<option value="${esc(val)}" ${curBase === val ? 'selected' : ''}>${esc(lbl)}</option>`).join('');
    } else if (id === 21) {
      const xPts = calcAuthoritativePts(21, 'Xalqaro sertifikat (o‘quvchi uchun)', 1) ?? 3;
      const customOpts = getCustomCertTypes(ind).map(t => [t[0], `${t[0]} — +${t[1]} ball`]);
      const baseOpts = [
        ['Xalqaro sertifikat (o‘quvchi uchun)', `Xalqaro sertifikat (o‘quvchi uchun) — +${xPts} ball`],
        ['Ingliz tili (CEFR, o‘quvchi uchun)', 'Ingliz tili (CEFR, o‘quvchi uchun: B1–C1)'],
        ['Milliy sertifikat (o‘quvchi uchun)', 'Milliy sertifikat (o‘quvchi uchun: C — A+)'],
        ...customOpts
      ];
      const isCustom = customOpts.some(o => o[0] === draftForm.type);
      const curBase = isCustom
        ? draftForm.type
        : (draftForm.type.startsWith('Milliy')
          ? 'Milliy sertifikat (o‘quvchi uchun)'
          : (draftForm.type.startsWith('Ingliz tili') ? 'Ingliz tili (CEFR, o‘quvchi uchun)' : 'Xalqaro sertifikat (o‘quvchi uchun)'));
      $('#at').innerHTML = baseOpts.map(([val, lbl]) => `<option value="${esc(val)}" ${curBase === val ? 'selected' : ''}>${esc(lbl)}</option>`).join('');
    } else {
      $('#at').innerHTML = ind.types.map(t => `<option value="${esc(t[0])}" data-pts="${t[1]}" ${draftForm.type === t[0] ? 'selected' : ''}>${esc(t[0])} — +${t[1]} ball</option>`).join('');
    }
    draftForm.type = $('#at').value;
    $('#adoc').innerHTML = `${icon('file-text', 16)}<div><div><b>Kerakli hujjat:</b> ${esc(ind.doc)}</div><div style="margin-top:2px"><b>Mas’ul baholovchi:</b> ${esc(ind.respStr)}</div></div>`;
    syncInd18ClassUI(id);
    syncCertSubFields();
  }

  function renderInd18Classes() {
    const chipsBox = $('#ind18-class-chips');
    if (!chipsBox) return;
    const allClasses = Array.from(new Set([...getAllSchoolClasses(ctx.users), ...draftForm.selectedClasses]));
    chipsBox.innerHTML = allClasses.map(cls => {
      const active = draftForm.selectedClasses.includes(cls);
      return `<button type="button" class="btn btn-sm ${active ? 'btn-primary' : 'btn-secondary'}" data-cls="${esc(cls)}" style="min-height:30px;padding:0 10px;font-size:12px">${esc(cls)}</button>`;
    }).join('');
    chipsBox.querySelectorAll('[data-cls]').forEach(b => {
      b.onclick = () => {
        const c = b.dataset.cls;
        if (draftForm.selectedClasses.includes(c)) {
          draftForm.selectedClasses = draftForm.selectedClasses.filter(x => x !== c);
        } else {
          draftForm.selectedClasses = [...draftForm.selectedClasses, c];
        }
        $('#aq').value = Math.max(1, draftForm.selectedClasses.length);
        ctx.setDirtyForm(true);
        renderInd18Classes();
        updatePts();
      };
    });
  }

  function syncInd18ClassUI(id) {
    const qtyField = $('#qty-field');
    const clsWrap = $('#ind18-class-wrap');
    const termWrap = $('#ind18-term-wrap');
    const dateField = $('#date-field');
    if (id === 18) {
      qtyField.style.display = 'none';
      dateField.style.display = 'none';
      clsWrap.style.display = 'flex';
      termWrap.style.display = 'grid';
      if (draftForm.selectedClasses.length > 0) {
        $('#aq').value = draftForm.selectedClasses.length;
      }
      renderInd18Classes();
    } else {
      qtyField.style.display = 'flex';
      dateField.style.display = 'flex';
      clsWrap.style.display = 'none';
      termWrap.style.display = 'none';
    }
  }

  function updatePts() {
    const id = Number($('#ai').value);
    const ind = IMAP[id];
    const resolvedType = resolveCertTypeName(id);
    const box = $('#pts-preview-box');
    if (!ind || !resolvedType) { box.style.display = 'none'; return; }
    const qty = Math.max(1, Math.min(50, Number($('#aq').value) || 1));
    draftForm.qty = qty;
    draftForm.type = resolvedType;
    const unitPts = calcAuthoritativePts(id, resolvedType, 1);
    const capped = calcAuthoritativePts(id, resolvedType, qty);
    if (unitPts == null || capped == null) { box.style.display = 'none'; return; }
    const raw = Math.round(unitPts * qty * 100) / 100;
    box.style.display = 'flex';
    const prevEl = $('#pts-preview');
    prevEl.innerHTML = (ind.max != null && raw > ind.max)
      ? `+${capped} ball <span class="badge badge-neutral" style="font-size:11px">limit: ${ind.max}</span>`
      : (ind.max == null
        ? `+${capped} ball <span class="badge badge-primary" style="font-size:11px">Cheklanmagan</span>`
        : `+${capped} ball`);
    prevEl.classList.remove('pts-pop');
    void prevEl.offsetWidth;
    prevEl.classList.add('pts-pop');
  }

  $('#ai').onchange = () => { ctx.setDirtyForm(true); syncTypeAndPreview(); };
  $('#at').onchange = () => { ctx.setDirtyForm(true); syncCertSubFields(); };
  $('#cert-level').onchange = e => { draftForm.certLevel = e.target.value; ctx.setDirtyForm(true); updatePts(); };
  $('#aq').oninput = () => { ctx.setDirtyForm(true); updatePts(); };
  $('#ind18-add-cls').onclick = () => {
    const inp = $('#ind18-custom-cls');
    const val = (inp?.value || '').trim().toUpperCase();
    if (!val) return;
    if (!draftForm.selectedClasses.includes(val)) {
      draftForm.selectedClasses = [...draftForm.selectedClasses, val];
    }
    inp.value = '';
    $('#aq').value = Math.max(1, draftForm.selectedClasses.length);
    ctx.setDirtyForm(true);
    renderInd18Classes();
    updatePts();
  };
  $('#ind18-year').onchange = e => { draftForm.academicYear = e.target.value; ctx.setDirtyForm(true); };
  $('#ind18-quarter').onchange = e => { draftForm.quarter = e.target.value; ctx.setDirtyForm(true); };
  $('#adt').onchange = e => { draftForm.date = e.target.value; ctx.setDirtyForm(true); };
  $('#ad').oninput = e => { draftForm.descr = e.target.value; ctx.setDirtyForm(Boolean(e.target.value.trim())); };

  if (draftForm.ind) syncTypeAndPreview();
  renderFilePreview();

  let submitting = false;
  $('#af').onsubmit = async e => {
    e.preventDefault();
    if (submitting) return;
    const errBox = $('#af-err');
    errBox.style.display = 'none';
    const showErr = m => { $('#af-err-txt').textContent = m; errBox.style.display = 'flex'; };

    const indId = Number($('#ai').value);
    const ind = IMAP[indId];
    if (!ind) return showErr('Iltimos, baholash mezonini tanlang.');
    if (indId === 18) {
      if (!draftForm.academicYear || !draftForm.quarter) {
        return showErr('O‘quv yili va chorakni tanlang.');
      }
      if (draftForm.selectedClasses.length === 0) {
        return showErr('Iltimos, kamida bitta sinfni tanlang.');
      }
    }
    const resolvedType = resolveCertTypeName(indId);
    const qty = indId === 18
      ? Math.max(1, Math.min(50, draftForm.selectedClasses.length))
      : Math.max(1, Math.min(50, Number($('#aq').value) || 1));
    const pts = calcAuthoritativePts(indId, resolvedType, qty);
    if (pts === null) return showErr('Mezon yoki miqdor noto‘g‘ri.');
    let descr = $('#ad').value.trim();
    if (descr.length < 3) return showErr('Batafsil tavsifni kiriting (kamida 3 belgi).');
    if (indId === 18 && draftForm.selectedClasses.length > 0 && !descr.includes('Sinflar:')) {
      const yr = $('#ind18-year')?.value || draftForm.academicYear;
      const qr = $('#ind18-quarter')?.value || draftForm.quarter;
      descr = `[${yr} · ${qr} | Sinflar: ${draftForm.selectedClasses.join(', ')}] ${descr}`;
    }

    submitting = true;
    const btn = $('#sub-btn');
    btn.disabled = true;
    let uploadedObject = null;

    try {
      let fname = null;
      let fpath = null;
      let fileHash = draftForm.fileHash || null;
      if (draftForm.file) {
        if (!fileHash) fileHash = await computeFileHash(draftForm.file);
        const dup = await api.checkDuplicateProof(fileHash);
        if (dup?.duplicate) {
          throw new Error('Bu tasdiqlovchi hujjat avval yuklangan (dublikat fayl).');
        }
        btn.innerHTML = `${icon('upload-cloud', 15)} Hujjat tayyorlanmoqda…`;
        const fileToUpload = await compressProofImage(draftForm.file);
        btn.innerHTML = `${icon('upload-cloud', 15)} Hujjat yuklanmoqda…`;
        const up = await api.uploadProofFile(fileToUpload);
        fname = up.fname;
        fpath = up.fpath;
        uploadedObject = up.objectName;
      }

      btn.innerHTML = `${icon('refresh-cw', 15)} Saqlanmoqda…`;
      await api.submitEntry({
        uid: ctx.me.id,
        ind: indId,
        type: resolvedType,
        qty,
        pts,
        descr,
        date: indId === 18 ? today : $('#adt').value,
        fname,
        fpath,
        file_hash: fileHash,
        status: 'pending',
        note: ''
      });

      if (draftForm.previewUrl) URL.revokeObjectURL(draftForm.previewUrl);
      draftForm = { ind: '', type: '', certLevel: 'B', qty: 1, selectedClasses: [], academicYear: defaultAcademicYear(), quarter: '1-chorak', date: today, descr: '', file: null, fileHash: null, previewUrl: null };
      ctx.setDirtyForm(false);
      toast('Yutuq muvaffaqiyatli yuborildi va tasdiqlash navbatiga qo‘yildi.', 'success');
      await ctx.refresh();
      ctx.navigate('my_results');
    } catch (err) {
      if (uploadedObject) {
        await api.deleteProofObject(uploadedObject);
      }
      showErr(err.message || 'Saqlashda xatolik yuz berdi. Qayta urinib ko‘ring.');
      btn.disabled = false;
      btn.innerHTML = `${icon('check-circle', 16)} Tasdiqlashga yuborish`;
      submitting = false;
    }
  };
}

/* ==========================================================================
   2. SPLIT-PANEL REVIEW CENTER (Desktop Split + Mobile Sheet)
   ========================================================================== */
export function renderReviews(el, ctx) {
  const { me, users, entries } = ctx;
  const userMap = new Map(users.map(u => [u.id, u]));
  const isDirector = me.role === 'director' || me.role === 'owner';

  const scopedEntries = entries.filter(e => {
    if (isDirector) return true;
    const ind = IMAP[e.ind];
    return ind && ind.resp.includes(me.name);
  });

  const counts = {
    pending: scopedEntries.filter(e => e.status === 'pending').length,
    approved: scopedEntries.filter(e => e.status === 'approved').length,
    rejected: scopedEntries.filter(e => e.status === 'rejected').length,
    all: scopedEntries.length
  };

  el.innerHTML = `
    <div class="stack-v">
      <div class="page-header">
        <div>
          <h1 class="page-title">Tasdiqlash markazi</h1>
          <p class="page-desc">
            ${isDirector
              ? 'Maktab direktori sifatida barcha 15 ta indikator bo‘yicha arizalarni ko‘rib chiqish.'
              : `Mas’ul ekspert (${esc(me.name)}) ga biriktirilgan mezonlar navbati.`}
          </p>
        </div>
      </div>

      <div class="card card-compact">
        <div class="filter-bar" style="margin-bottom:0">
          <div class="tabs-pill" role="tablist">
            <button type="button" class="tab-btn ${revState.status === 'pending' ? 'active' : ''}" data-rev-st="pending">Kutilmoqda <span class="tab-count">${counts.pending}</span></button>
            <button type="button" class="tab-btn ${revState.status === 'approved' ? 'active' : ''}" data-rev-st="approved">Tasdiqlangan <span class="tab-count">${counts.approved}</span></button>
            <button type="button" class="tab-btn ${revState.status === 'rejected' ? 'active' : ''}" data-rev-st="rejected">Rad etilgan <span class="tab-count">${counts.rejected}</span></button>
            <button type="button" class="tab-btn ${revState.status === 'all' ? 'active' : ''}" data-rev-st="all">Barchasi <span class="tab-count">${counts.all}</span></button>
          </div>
          <div class="filter-controls" style="justify-content:flex-end">
            <div class="input-icon-wrap" style="min-width:190px;max-width:250px">
              <span class="input-leading">${icon('search', 15)}</span>
              <input id="rev-search" class="input has-leading" type="search" value="${esc(revState.search)}" placeholder="Pedagog yoki tavsif…">
            </div>
            <select id="rev-ind" class="input" style="width:auto;max-width:230px">
              <option value="all">Barcha mezonlar</option>
              ${IND.filter(i => isDirector || i.resp.includes(me.name)).map(i => `<option value="${i.id}" ${revState.ind === String(i.id) ? 'selected' : ''}>${i.id}. ${esc(i.name)}</option>`).join('')}
            </select>
          </div>
        </div>
      </div>

      <div id="rev-split-zone"></div>
    </div>
  `;

  function buildDetailHtml(sel) {
    const owner = userMap.get(sel.uid);
    const ind = IMAP[sel.ind];
    const isOwn = sel.uid === me.id;
    const isImg = sel.fpath && /\.(png|jpe?g|webp)(\?|$)/i.test(sel.fpath);
    return `
      <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:12px;flex-wrap:wrap;padding-bottom:16px;border-bottom:1px solid var(--border)">
        <div style="display:flex;align-items:center;gap:12px">
          ${avatarHtml(owner?.name || '?', 'lg', owner?.avatar_url)}
          <div>
            <div style="font-size:16px;font-weight:700">${esc(owner?.name || 'Noma’lum')}</div>
            <div style="font-size:12.5px;color:var(--text-muted)">${esc(owner?.subject || 'Pedagog')} · ${formatDateUz(sel.date)}</div>
          </div>
        </div>
        <div style="text-align:right">
          ${badgeStatus(sel.status)}
          <div style="font-size:20px;font-weight:700;color:var(--primary);margin-top:4px">+${sel.pts} ball</div>
        </div>
      </div>

      <div class="stack-v" style="gap:14px;margin-top:16px">
        <div style="padding:12px 14px;border-radius:12px;background:var(--surface-soft);border:1px solid var(--border)">
          <div style="font-size:12px;color:var(--text-muted)">Mezon va yutuq turi</div>
          <div style="font-weight:600;margin-top:2px">${sel.ind}. ${esc(ind?.name || '')} (${ind?.max != null ? `maks: ${ind.max} ball` : 'cheklanmagan'})</div>
          <div style="font-size:13px;color:var(--primary);margin-top:3px">${esc(sel.type)} × ${sel.qty} ta</div>
          <div style="font-size:11.5px;color:var(--text-muted);margin-top:4px">Mas’ul: ${esc(ind?.respStr || '')}</div>
        </div>

        <div>
          <div style="font-size:12px;font-weight:600;color:var(--text-muted);margin-bottom:4px">Pedagog tavsifi</div>
          <div style="font-size:13.5px;line-height:1.55;color:var(--text)">${esc(sel.descr)}</div>
        </div>

        <div>
          <div style="font-size:12px;font-weight:600;color:var(--text-muted);margin-bottom:6px">Tasdiqlovchi hujjat</div>
          ${sel.fpath ? `
            <div style="display:flex;flex-direction:column;gap:8px">
              ${isImg ? `<img src="${esc(sel.fpath)}" alt="Tasdiqlovchi hujjat" style="max-height:240px;width:100%;object-fit:contain;border-radius:10px;border:1px solid var(--border);background:var(--surface-soft)">` : ''}
              <div>
                <a href="${esc(sel.fpath)}" target="_blank" rel="noopener" class="btn btn-secondary btn-sm">${icon('external-link', 14)} Hujjatni ochish (${esc(sel.fname || 'Fayl')})</a>
              </div>
            </div>
          ` : '<span style="font-size:13px;color:var(--text-muted)">Hujjat biriktirilmagan</span>'}
        </div>

        ${isOwn && !isDirector ? `
          <div class="form-alert warning">
            ${icon('shield', 16)}
            <span>O‘z yutug‘ingizni tasdiqlay olmaysiz. Uni boshqa mas’ul ekspert yoki direktor ko‘rib chiqadi.</span>
          </div>
        ` : `
          <div class="field" style="padding-top:8px;border-top:1px solid var(--border)">
            <label for="rev-inline-note">Ekspert izohi (rad etilganda sabab majburiy)</label>
            <textarea id="rev-inline-note" class="input" rows="2" placeholder="Izoh yoki rad etish sababini yozing…">${esc(sel.note || '')}</textarea>
          </div>
          <div style="display:flex;gap:10px;flex-wrap:wrap">
            ${sel.status !== 'approved' ? `<button type="button" class="btn btn-success" id="rev-do-approve" style="flex:1">${icon('check', 15)} Tasdiqlash</button>` : ''}
            ${sel.status !== 'rejected' ? `<button type="button" class="btn btn-danger" id="rev-do-reject" style="flex:1">${icon('x', 15)} Rad etish</button>` : ''}
            ${isDirector && sel.status !== 'pending' ? `<button type="button" class="btn btn-secondary" id="rev-do-revert" style="flex:1">${icon('undo-2', 15)} Qayta tekshiruvga</button>` : ''}
          </div>
        `}
      </div>
    `;
  }

  function bindDecisionHandlers(container, sel, onDone) {
    const handleDecision = async status => {
      const note = ($('#rev-inline-note', container)?.value || '').trim();
      if (status === 'rejected' && !note) {
        return toast('Rad etish uchun sabab kiritilishi shart.', 'warning');
      }
      const b1 = $('#rev-do-approve', container);
      const b2 = $('#rev-do-reject', container);
      if (b1) b1.disabled = true;
      if (b2) b2.disabled = true;
      try {
        await api.reviewEntry(sel.id, status, note, me.id);
        toast(status === 'approved' ? 'Yutuq muvaffaqiyatli tasdiqlandi.' : 'Ariza rad etildi.', status === 'approved' ? 'success' : 'info');
        if (onDone) onDone();
        await ctx.refresh();
      } catch (err) {
        toast('Xatolik: ' + err.message, 'error');
        if (b1) b1.disabled = false;
        if (b2) b2.disabled = false;
      }
    };
    const appBtn = $('#rev-do-approve', container);
    if (appBtn) appBtn.onclick = () => handleDecision('approved');
    const rejBtn = $('#rev-do-reject', container);
    if (rejBtn) rejBtn.onclick = () => handleDecision('rejected');
    const revBtn = $('#rev-do-revert', container);
    if (revBtn) {
      revBtn.onclick = async () => {
        const note = ($('#rev-inline-note', container)?.value || '').trim();
        if (note.length < 5) {
          return toast('Qarorni bekor qilish uchun kamida 5 ta belgili sabab yozing.', 'warning');
        }
        revBtn.disabled = true;
        try {
          await api.revertEntryDecision(sel.id, note);
          toast('Qaror bekor qilindi va qayta tekshiruvga o‘tkazildi.', 'info');
          if (onDone) onDone();
          await ctx.refresh();
        } catch (err) {
          toast('Xatolik: ' + err.message, 'error');
          revBtn.disabled = false;
        }
      };
    }
  }

  function renderSplit() {
    const q = revState.search.trim().toLowerCase();
    const filtered = scopedEntries.filter(e => {
      if (revState.status !== 'all' && e.status !== revState.status) return false;
      if (revState.ind !== 'all' && String(e.ind) !== revState.ind) return false;
      if (q) {
        const u = userMap.get(e.uid);
        const ind = IMAP[e.ind];
        const hay = `${u?.name || ''} ${u?.subject || ''} ${ind?.name || ''} ${e.type || ''} ${e.descr || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const zone = $('#rev-split-zone');
    if (filtered.length === 0) {
      zone.innerHTML = `<div class="card">${emptyStateHtml({
        iconName: 'check-circle',
        title: revState.status === 'pending' ? 'Tasdiqlash kutayotgan arizalar yo‘q' : 'Arizalar topilmadi',
        desc: 'Tanlangan filtrlar bo‘yicha hech qanday ariza aniqlanmadi.'
      })}</div>`;
      return;
    }

    if (!filtered.some(e => e.id === revState.selectedId)) {
      revState.selectedId = filtered[0].id;
    }
    const sel = filtered.find(e => e.id === revState.selectedId) || filtered[0];

    zone.innerHTML = `
      <div class="review-split">
        <div class="review-queue-list" role="listbox" aria-label="Arizalar navbati">
          ${filtered.map(e => {
            const u = userMap.get(e.uid);
            return `
              <button type="button" class="review-queue-item ${e.id === sel.id ? 'active' : ''}" data-q-id="${e.id}">
                <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:4px">
                  <span style="font-size:13px;font-weight:600;color:var(--text)">${esc(u?.name || 'Pedagog')}</span>
                  <span class="badge badge-primary">+${e.pts} ball</span>
                </div>
                <div style="font-size:12px;color:var(--text-2);white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${e.ind}. ${esc(IMAP[e.ind]?.name || '')}</div>
                <div style="display:flex;justify-content:space-between;align-items:center;margin-top:6px">
                  <span style="font-size:11.5px;color:var(--text-muted)">${formatDateUz(e.date)}</span>
                  ${badgeStatus(e.status)}
                </div>
              </button>
            `;
          }).join('')}
        </div>

        <div class="card hide-xs" id="rev-detail-pane">${buildDetailHtml(sel)}</div>
      </div>
    `;

    const pane = $('#rev-detail-pane', zone);
    if (pane) bindDecisionHandlers(pane, sel);

    $$('[data-q-id]', zone).forEach(btn => {
      btn.onclick = () => {
        const id = Number(btn.dataset.qId);
        revState.selectedId = id;
        const picked = filtered.find(x => x.id === id);
        if (window.innerWidth < 768 && picked) {
          openDetailDrawer({
            title: 'Arizani ko‘rib chiqish',
            subtitle: `${picked.ind}. ${IMAP[picked.ind]?.name || ''}`,
            bodyHtml: buildDetailHtml(picked),
            onMount: panel => bindDecisionHandlers(panel, picked, () => closeModal(true))
          });
        } else {
          renderSplit();
        }
      };
    });
  }

  $$('[data-rev-st]').forEach(btn => {
    btn.onclick = () => {
      revState.status = btn.dataset.revSt;
      $$('[data-rev-st]').forEach(b => b.classList.toggle('active', b.dataset.revSt === revState.status));
      syncLiquidPills(el);
      renderSplit();
    };
  });
  $('#rev-search').oninput = e => { revState.search = e.target.value; renderSplit(); };
  $('#rev-ind').onchange = e => { revState.ind = e.target.value; renderSplit(); };

  syncLiquidPills(el);
  renderSplit();
}

/* ==========================================================================
   3. CRITERIA EXPLORER (26-AF Decree 15 Indicators)
   ========================================================================== */
export function renderCriteria(el, ctx) {
  const highlightId = ctx.params?.highlightInd || null;
  const isDirector = ctx.me.role === 'director' || ctx.me.role === 'owner';
  if (!isDirector) critState.editing = false;

  // Working draft when director is in edit mode
  let draft = exportScoringConfig();

  function renderAll() {
    const activeSec = critState.editing ? draft.sec : SEC;
    const totalMax = Math.round((Number(activeSec.A?.[1] || 0) + Number(activeSec.B?.[1] || 0) + Number(activeSec.C?.[1] || 0)) * 100) / 100;

    el.innerHTML = `
      <div class="stack-v">
        <div class="page-header">
          <div>
            <h1 class="page-title">Baholash mezonlari (26-AF buyruq)</h1>
            <p class="page-desc">3 ta bo‘lim, ${IND.length} ta indikator, ijro intizomi va jami ${totalMax} ballik baholash tizimi.</p>
          </div>
          <div class="page-actions" style="display:flex;gap:8px;flex-wrap:wrap">
            ${ctx.me.role === 'teacher'
              ? `<button type="button" class="btn btn-primary" id="crit-add-btn">${icon('plus', 15)} Yutuq kiritish</button>`
              : ''}
            ${isDirector && !critState.editing
              ? `<button type="button" class="btn btn-primary" id="crit-edit-toggle">${icon('settings', 15)} Ballarni boshqarish</button>`
              : ''}
            ${isDirector && critState.editing
              ? `
                <button type="button" class="btn btn-secondary" id="crit-preset-btn" title="1-bet (A2–C18) va 2-bet (C19–C20 + Ijro intizomi) jadvalini qo‘llash">${icon('layers', 15)} Yangi jadval (A2–C20)</button>
                <button type="button" class="btn btn-ghost" id="crit-reset-btn">26-AF standarti</button>
                <button type="button" class="btn btn-ghost" id="crit-cancel-btn">Bekor qilish</button>
                <button type="button" class="btn btn-primary" id="crit-save-btn" ${critState.saving ? 'disabled' : ''}>${icon('check', 15)} ${critState.saving ? 'Saqlanmoqda…' : 'Saqlash'}</button>
              `
              : ''}
          </div>
        </div>

        ${isDirector && critState.editing ? `
          <div class="card card-compact" style="border-color:var(--primary);background:var(--primary-soft)">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap">
              <div>
                <div style="font-weight:700;font-size:14px;color:var(--primary)">Direktor boshqaruv rejimi faol</div>
                <div style="font-size:12.5px;color:var(--text-2);margin-top:2px">Barcha sertifikatlar, tanlovlar, ko‘rsatkichlar va ijro intizomi ballarini o‘zgartirishingiz, yangi tur qo‘shishingiz yoki o‘chirishingiz mumkin.</div>
              </div>
              <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center">
                <label style="font-size:12px;font-weight:600">A maks: <input type="number" step="1" min="0" class="input" id="sec-max-A" value="${Number(draft.sec.A[1])}" style="width:74px;display:inline-block;padding:4px 8px"></label>
                <label style="font-size:12px;font-weight:600">B maks: <input type="number" step="1" min="0" class="input" id="sec-max-B" value="${Number(draft.sec.B[1])}" style="width:74px;display:inline-block;padding:4px 8px"></label>
                <label style="font-size:12px;font-weight:600">C maks: <input type="number" step="1" min="0" class="input" id="sec-max-C" value="${Number(draft.sec.C[1])}" style="width:74px;display:inline-block;padding:4px 8px"></label>
              </div>
            </div>
          </div>
        ` : ''}

        <div class="grid-3">
          <div class="card card-compact"><span class="badge badge-primary">A bo‘lim · ${activeSec.A[1]} ball</span><div style="font-size:15px;font-weight:600;margin-top:8px">${esc(activeSec.A[0])}</div><div style="font-size:12px;color:var(--text-muted);margin-top:3px">1–7 indikatorlar · Salohiyat va metodika</div></div>
          <div class="card card-compact"><span class="badge badge-success">B bo‘lim · ${activeSec.B[1]} ball</span><div style="font-size:15px;font-weight:600;margin-top:8px">${esc(activeSec.B[0])}</div><div style="font-size:12px;color:var(--text-muted);margin-top:3px">14–17 indikatorlar · Olimpiada va loyihalar</div></div>
          <div class="card card-compact"><span class="badge badge-warning">C bo‘lim · ${activeSec.C[1]} ball</span><div style="font-size:15px;font-weight:600;margin-top:8px">${esc(activeSec.C[0])}</div><div style="font-size:12px;color:var(--text-muted);margin-top:3px">18–21 indikatorlar · O‘zlashtirish va faollik</div></div>
        </div>

        <div class="card">
          <div class="filter-bar">
            <div class="tabs-pill">
              <button type="button" class="tab-btn ${critState.sec === 'all' ? 'active' : ''}" data-csec="all">Barchasi (${IND.length})</button>
              <button type="button" class="tab-btn ${critState.sec === 'A' ? 'active' : ''}" data-csec="A">A bo‘lim</button>
              <button type="button" class="tab-btn ${critState.sec === 'B' ? 'active' : ''}" data-csec="B">B bo‘lim</button>
              <button type="button" class="tab-btn ${critState.sec === 'C' ? 'active' : ''}" data-csec="C">C bo‘lim</button>
              <button type="button" class="tab-btn ${critState.sec === 'D' ? 'active' : ''}" data-csec="D">Ijro intizomi</button>
            </div>
            <div class="input-icon-wrap" style="min-width:220px;max-width:320px;flex:1">
              <span class="input-leading">${icon('search', 15)}</span>
              <input id="crit-search" class="input has-leading" type="search" value="${esc(critState.search)}" placeholder="Mezon, sertifikat yoki mas’ul…">
            </div>
          </div>
          <div id="crit-zone"></div>
        </div>
      </div>
    `;

    bindHeaderHandlers();
    syncLiquidPills(el);
    renderCritZone();
  }

  function renderDisciplineHtml(q) {
    const discList = critState.editing ? draft.discipline : DISCIPLINE_RULES;
    const filteredDisc = discList.filter(d => {
      if (!q) return true;
      return `${d.name} ${d.note || ''}`.toLowerCase().includes(q);
    });
    if (filteredDisc.length === 0 && critState.sec === 'D') {
      return emptyStateHtml({ iconName: 'book-open', title: 'Bo‘lim topilmadi', desc: 'Qidiruv so‘zini o‘zgartirib ko‘ring.' });
    }
    if (filteredDisc.length === 0) return '';

    return `
      <div class="card card-compact" style="margin-top:16px;box-shadow:none;border-color:var(--border-strong, var(--border))">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:12px;flex-wrap:wrap">
          <div>
            <span class="badge badge-warning">Ijro intizomi (+ / -)</span>
            <h4 style="font-size:15px;font-weight:700;margin-top:6px">Bo‘limlar bo‘yicha ijro intizomi va sinf rahbarlik faoliyati</h4>
          </div>
          ${critState.editing
            ? `<button type="button" class="btn btn-secondary btn-sm" id="add-disc-btn">${icon('plus', 14)} Bo‘lim qo‘shish</button>`
            : ''}
        </div>
        <div class="grid-2" style="gap:10px">
          ${discList.map((d, idx) => {
            if (q && !`${d.name} ${d.note || ''}`.toLowerCase().includes(q)) return '';
            if (critState.editing) {
              return `
                <div style="display:flex;gap:8px;align-items:center;padding:8px 10px;border-radius:10px;background:var(--surface-soft);border:1px solid var(--border)">
                  <input type="text" class="input" data-disc-name="${idx}" value="${esc(d.name)}" placeholder="Bo‘lim nomi" style="flex:1;min-width:120px;padding:6px 8px;font-size:13px">
                  <input type="number" step="1" min="0" class="input" data-disc-max="${idx}" value="${Number(d.max)}" style="width:72px;padding:6px 8px;font-size:13px;text-align:right" title="Maksimal ± ball">
                  <span style="font-size:12px;font-weight:700;color:var(--text-muted)">±</span>
                  <button type="button" class="btn btn-ghost btn-sm" data-disc-del="${idx}" title="O‘chirish" style="color:var(--danger);padding:4px 6px">${icon('trash-2', 14)}</button>
                </div>
              `;
            }
            return `
              <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;padding:10px 12px;border-radius:10px;background:var(--surface-soft)">
                <div>
                  <div style="font-size:13.5px;font-weight:600">${esc(d.name)}</div>
                  ${d.note ? `<div style="font-size:11.5px;color:var(--text-muted);margin-top:2px">${esc(d.note)}</div>` : ''}
                </div>
                <span class="badge badge-neutral" style="font-weight:700">${d.max} ball (${d.mode || '±'})</span>
              </div>
            `;
          }).join('')}
        </div>
      </div>
    `;
  }

  function renderCritZone() {
    const q = critState.search.trim().toLowerCase();
    const zone = $('#crit-zone');

    if (critState.sec === 'D') {
      zone.innerHTML = renderDisciplineHtml(q);
      bindZoneHandlers();
      return;
    }

    const draftMap = Object.fromEntries(draft.indicators.map(x => [x.id, x]));
    const filtered = IND.filter(i => {
      if (critState.sec !== 'all' && i.sec !== critState.sec) return false;
      if (q) {
        const dInd = critState.editing ? draftMap[i.id] : i;
        const typesList = dInd?.types || i.types;
        const hay = `${i.id} ${i.name} ${i.doc} ${i.respStr} ${typesList.map(t => t[0]).join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (filtered.length === 0) {
      zone.innerHTML = emptyStateHtml({ iconName: 'book-open', title: 'Mezon topilmadi', desc: 'Qidiruv so‘zini o‘zgartirib ko‘ring.' });
      return;
    }

    zone.innerHTML = `
      <div class="grid-2">
        ${filtered.map(i => {
          const dInd = critState.editing ? draftMap[i.id] : i;
          const curMax = dInd ? dInd.max : i.max;
          const curTypes = dInd ? dInd.types : i.types;
          return `
          <div class="card card-compact stagger-item" style="box-shadow:none;${highlightId === i.id ? 'border-color:var(--primary);box-shadow:0 0 0 3px var(--primary-glow)' : ''}">
            <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:10px;margin-bottom:10px">
              <div>
                <span class="badge ${i.sec === 'A' ? 'badge-primary' : (i.sec === 'B' ? 'badge-success' : 'badge-warning')}">${i.sec}-${i.id}</span>
                <h4 style="font-size:14.5px;font-weight:600;margin-top:6px">${esc(i.name)}</h4>
              </div>
              ${critState.editing ? `
                <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;justify-content:flex-end">
                  <label style="font-size:11.5px;display:flex;align-items:center;gap:4px;cursor:pointer">
                    <input type="checkbox" data-ind-uncap="${i.id}" ${curMax == null ? 'checked' : ''}> Cheksiz
                  </label>
                  ${curMax != null
                    ? `<input type="number" step="0.5" min="0" class="input" data-ind-max="${i.id}" value="${Number(curMax)}" style="width:68px;padding:4px 6px;font-size:12.5px;text-align:right" title="Maksimal ball">`
                    : `<span class="badge badge-primary" style="font-size:11px">Cheklanmagan</span>`}
                </div>
              ` : `
                <span class="badge ${curMax != null ? 'badge-neutral' : 'badge-primary'}" style="font-weight:700">${curMax != null ? `Maks: ${curMax} ball` : 'Cheklanmagan'}</span>
              `}
            </div>
            <div style="display:flex;flex-direction:column;gap:5px;margin-bottom:12px">
              ${curTypes.map((t, tIdx) => critState.editing ? `
                <div style="display:flex;align-items:center;gap:6px;padding:4px 6px;border-radius:8px;background:var(--surface-soft)">
                  <input type="text" class="input" data-type-name="${i.id}:${tIdx}" value="${esc(t[0])}" style="flex:1;min-width:110px;padding:5px 8px;font-size:12.5px">
                  <input type="number" step="0.5" min="0" class="input" data-type-pts="${i.id}:${tIdx}" value="${Number(t[1])}" style="width:68px;padding:5px 8px;font-size:12.5px;text-align:right">
                  <button type="button" class="btn btn-ghost btn-sm" data-type-del="${i.id}:${tIdx}" title="Tur o‘chirish" style="color:var(--danger);padding:4px 6px" ${curTypes.length <= 1 ? 'disabled' : ''}>${icon('trash-2', 13)}</button>
                </div>
              ` : `
                <div style="display:flex;justify-content:space-between;font-size:12.5px;padding:6px 10px;border-radius:8px;background:var(--surface-soft)">
                  <span>${esc(t[0])}</span>
                  <b style="color:var(--primary)">+${t[1]} ball</b>
                </div>
              `).join('')}
              ${critState.editing ? `
                <button type="button" class="btn btn-ghost btn-sm" data-type-add="${i.id}" style="align-self:flex-start;font-size:12px;margin-top:2px">${icon('plus', 13)} Yangi tur / sertifikat qo‘shish</button>
              ` : ''}
            </div>
            <div style="font-size:12px;color:var(--text-muted);line-height:1.5;border-top:1px solid var(--border);padding-top:10px">
              <div><b>Kerakli hujjat:</b> ${esc(i.doc)}</div>
              <div style="margin-top:2px"><b>Mas’ul ekspert:</b> ${esc(i.respStr)}</div>
            </div>
          </div>
          `;
        }).join('')}
      </div>
      ${critState.sec === 'all' ? renderDisciplineHtml(q) : ''}
    `;
    bindZoneHandlers();
  }

  function bindZoneHandlers() {
    if (!critState.editing) return;

    $$('[data-ind-uncap]').forEach(cb => {
      cb.onchange = () => {
        const id = Number(cb.dataset.indUncap);
        const item = draft.indicators.find(x => x.id === id);
        if (!item) return;
        item.max = cb.checked ? null : (IMAP[id]?.max ?? 10);
        renderCritZone();
      };
    });

    $$('[data-ind-max]').forEach(inp => {
      inp.oninput = () => {
        const id = Number(inp.dataset.indMax);
        const item = draft.indicators.find(x => x.id === id);
        const val = Number(inp.value);
        if (item && Number.isFinite(val) && val >= 0) item.max = val;
      };
    });

    $$('[data-type-name]').forEach(inp => {
      inp.oninput = () => {
        const [idStr, idxStr] = inp.dataset.typeName.split(':');
        const item = draft.indicators.find(x => x.id === Number(idStr));
        if (item && item.types[Number(idxStr)]) {
          item.types[Number(idxStr)][0] = inp.value;
        }
      };
    });

    $$('[data-type-pts]').forEach(inp => {
      inp.oninput = () => {
        const [idStr, idxStr] = inp.dataset.typePts.split(':');
        const item = draft.indicators.find(x => x.id === Number(idStr));
        const val = Number(inp.value);
        if (item && item.types[Number(idxStr)] && Number.isFinite(val) && val >= 0) {
          item.types[Number(idxStr)][1] = Math.round(val * 100) / 100;
        }
      };
    });

    $$('[data-type-del]').forEach(btn => {
      btn.onclick = () => {
        const [idStr, idxStr] = btn.dataset.typeDel.split(':');
        const item = draft.indicators.find(x => x.id === Number(idStr));
        if (item && item.types.length > 1) {
          item.types.splice(Number(idxStr), 1);
          renderCritZone();
        }
      };
    });

    $$('[data-type-add]').forEach(btn => {
      btn.onclick = () => {
        const item = draft.indicators.find(x => x.id === Number(btn.dataset.typeAdd));
        if (item) {
          item.types.push([`Yangi tur ${item.types.length + 1}`, 2]);
          renderCritZone();
        }
      };
    });

    $$('[data-disc-name]').forEach(inp => {
      inp.oninput = () => {
        const idx = Number(inp.dataset.discName);
        if (draft.discipline[idx]) draft.discipline[idx].name = inp.value;
      };
    });

    $$('[data-disc-max]').forEach(inp => {
      inp.oninput = () => {
        const idx = Number(inp.dataset.discMax);
        const val = Number(inp.value);
        if (draft.discipline[idx] && Number.isFinite(val) && val >= 0) {
          draft.discipline[idx].max = val;
        }
      };
    });

    $$('[data-disc-del]').forEach(btn => {
      btn.onclick = () => {
        const idx = Number(btn.dataset.discDel);
        draft.discipline.splice(idx, 1);
        renderCritZone();
      };
    });

    const addDisc = $('#add-disc-btn');
    if (addDisc) {
      addDisc.onclick = () => {
        draft.discipline.push({
          id: `disc_${Date.now()}`,
          name: 'Yangi bo‘lim',
          max: 10,
          mode: '±',
          active: true,
          note: 'Ijro intizomi (+ / -)'
        });
        renderCritZone();
      };
    }
  }

  function bindHeaderHandlers() {
    const ab = $('#crit-add-btn');
    if (ab) ab.onclick = () => ctx.navigate('add_entry');

    const editBtn = $('#crit-edit-toggle');
    if (editBtn) {
      editBtn.onclick = () => {
        draft = exportScoringConfig();
        critState.editing = true;
        renderAll();
      };
    }

    const cancelBtn = $('#crit-cancel-btn');
    if (cancelBtn) {
      cancelBtn.onclick = () => {
        critState.editing = false;
        draft = exportScoringConfig();
        renderAll();
      };
    }

    const presetBtn = $('#crit-preset-btn');
    if (presetBtn) {
      presetBtn.onclick = () => {
        draft = buildHandwrittenPresetConfig();
        renderAll();
        toast('Yangi jadval (A2–C20 + Ijro intizomi) yuklandi. Saqlash tugmasini bosing.', 'info');
      };
    }

    const resetBtn = $('#crit-reset-btn');
    if (resetBtn) {
      resetBtn.onclick = () => {
        draft = JSON.parse(JSON.stringify(DEFAULT_SCORING_CONFIG));
        renderAll();
        toast('26-AF standart qiymatlari yuklandi. Saqlash tugmasini bosing.', 'info');
      };
    }

    ['A', 'B', 'C'].forEach(k => {
      const sInp = $(`#sec-max-${k}`);
      if (sInp) {
        sInp.oninput = () => {
          const val = Number(sInp.value);
          if (Number.isFinite(val) && val >= 0) draft.sec[k][1] = val;
        };
      }
    });

    const saveBtn = $('#crit-save-btn');
    if (saveBtn) {
      saveBtn.onclick = async () => {
        // Validate non-empty type names
        for (const ind of draft.indicators) {
          ind.types = ind.types.filter(t => String(t[0] || '').trim() !== '');
          if (ind.types.length === 0) {
            return toast(`Indikator ${ind.id} uchun kamida 1 ta tur bo‘lishi kerak.`, 'warning');
          }
        }
        draft.discipline = draft.discipline.filter(d => String(d.name || '').trim() !== '');
        critState.saving = true;
        renderAll();
        try {
          const applied = applyScoringConfig(draft);
          const res = await api.saveScoringConfig(applied);
          critState.editing = false;
          toast(
            res?.localOnly
              ? 'Ballar lokal saqlandi! Supabase bazasiga yozish uchun v15 SQL migratsiyasini ishga tushiring.'
              : 'Barcha ballar va mezonlar muvaffaqiyatli saqlandi!',
            'success'
          );
          renderAll();
        } catch (err) {
          toast(err.message || 'Saqlashda xatolik yuz berdi.', 'error');
        } finally {
          critState.saving = false;
          renderAll();
        }
      };
    }

    $$('[data-csec]').forEach(btn => {
      btn.onclick = () => {
        critState.sec = btn.dataset.csec;
        $$('[data-csec]').forEach(b => b.classList.toggle('active', b.dataset.csec === critState.sec));
        syncLiquidPills(el);
        renderCritZone();
      };
    });

    const sInput = $('#crit-search');
    if (sInput) {
      sInput.oninput = e => { critState.search = e.target.value; renderCritZone(); };
    }
  }

  renderAll();
}

// Owner Studio — Stealth Super-Admin Full No-Code Site & Platform Manager
import {
  IND,
  ACCENT_PRESETS,
  exportSiteConfig,
  applySiteConfig,
  resetSiteConfig
} from '../config.js';
import { api } from '../api.js';
import { icon } from '../icons.js';
import { $, $$, esc, toast, confirmDialog } from '../ui.js';
import { syncLiquidPills } from '../motion.js';

let studioTab = 'brand';
let saving = false;

export function resetOwnerStudioState() {
  studioTab = 'brand';
  saving = false;
}

export function renderOwnerStudio(el, ctx) {
  if (ctx.me?.role !== 'owner') {
    el.innerHTML = `<div class="card"><p style="color:var(--text-muted)">Bu bo‘limga kirish huquqi cheklangan.</p></div>`;
    return;
  }

  let draft = exportSiteConfig();

  function renderView() {
    el.innerHTML = `
      <div class="stack-v">
        <div class="page-header">
          <div>
            <div style="display:flex;align-items:center;gap:8px;margin-bottom:4px">
              <span class="badge badge-primary">${icon('sparkles', 13)} Maxfiy boshqaruv</span>
              <span class="badge badge-neutral">Kodsiz tahrirlash</span>
            </div>
            <h1 class="page-title">Owner Studio — Saytni to‘liq boshqarish</h1>
            <p class="page-desc">Brending, ochiq bosh sahifa, dizayn, modullar, FAQ va barcha mezonlarni kod yozmasdan jonli boshqaring.</p>
          </div>
          <div class="page-actions" style="display:flex;gap:8px;flex-wrap:wrap">
            <button type="button" class="btn btn-secondary" id="ow-goto-criteria">${icon('book-open', 15)} Ballar va mezonlar</button>
            <button type="button" class="btn btn-ghost" id="ow-reset-btn">Standartga qaytarish</button>
            <button type="button" class="btn btn-primary" id="ow-save-btn" ${saving ? 'disabled' : ''}>
              ${icon('check', 15)} ${saving ? 'Saqlanmoqda…' : 'Barchasini saqlash'}
            </button>
          </div>
        </div>

        <div class="card card-compact">
          <div class="tabs-pill" style="flex-wrap:wrap">
            <button type="button" class="tab-btn ${studioTab === 'brand' ? 'active' : ''}" data-ow-tab="brand">${icon('globe', 14)} Brending & Bosh sahifa</button>
            <button type="button" class="tab-btn ${studioTab === 'sections' ? 'active' : ''}" data-ow-tab="sections">${icon('layers', 14)} Bo‘limlar & Modullar</button>
            <button type="button" class="tab-btn ${studioTab === 'theme' ? 'active' : ''}" data-ow-tab="theme">${icon('sparkles', 14)} Dizayn & Ranglar</button>
            <button type="button" class="tab-btn ${studioTab === 'faq' ? 'active' : ''}" data-ow-tab="faq">${icon('book-open', 14)} Savol-Javob (FAQ)</button>
            <button type="button" class="tab-btn ${studioTab === 'system' ? 'active' : ''}" data-ow-tab="system">${icon('shield', 14)} Tezkor boshqaruv & Zaxira</button>
          </div>
        </div>

        <div id="ow-tab-body"></div>
      </div>
    `;

    renderTabBody();
    bindTopActions();
    syncLiquidPills(el);
  }

  function renderTabBody() {
    const box = $('#ow-tab-body');
    if (!box) return;

    if (studioTab === 'brand') {
      box.innerHTML = `
        <div class="grid-2" style="gap:16px">
          <div class="card">
            <h3 style="font-size:15.5px;font-weight:700;margin-bottom:14px">Maktab brendi va sarlavhalar</h3>
            <div class="stack-v" style="gap:12px">
              <div class="field">
                <label>Maktab to‘liq nomi</label>
                <input class="input" data-bind="brand.schoolName" value="${esc(draft.brand.schoolName)}">
              </div>
              <div class="grid-2" style="gap:10px">
                <div class="field">
                  <label>Qisqa nom (Logo yonida)</label>
                  <input class="input" data-bind="brand.shortName" value="${esc(draft.brand.shortName)}">
                </div>
                <div class="field">
                  <label>Yuqori badge matni</label>
                  <input class="input" data-bind="brand.badgeText" value="${esc(draft.brand.badgeText)}">
                </div>
              </div>
              <div class="field">
                <label>Qisqa izoh (Navbar osti)</label>
                <input class="input" data-bind="brand.subLabel" value="${esc(draft.brand.subLabel)}">
              </div>
              <div class="field">
                <label>Footer (Pastki qism matni)</label>
                <input class="input" data-bind="brand.footerText" value="${esc(draft.brand.footerText)}">
              </div>
              <div class="field">
                <label>Joriy o‘quv yili</label>
                <input class="input" data-bind="brand.academicYear" value="${esc(draft.brand.academicYear || '2026–2027')}" placeholder="2026–2027">
              </div>
            </div>
          </div>

          <div class="card">
            <h3 style="font-size:15.5px;font-weight:700;margin-bottom:14px">Ochiq bosh sahifa (Hero) matnlari</h3>
            <div class="stack-v" style="gap:12px">
              <div class="field">
                <label>Asosiy Hero sarlavha (H1)</label>
                <input class="input" data-bind="hero.title" value="${esc(draft.hero.title)}">
              </div>
              <div class="field">
                <label>Ikkinchi sarlavha (Tagline)</label>
                <input class="input" data-bind="hero.tagline" value="${esc(draft.hero.tagline)}">
              </div>
              <div class="field">
                <label>Batafsil tavsif</label>
                <textarea class="input" rows="3" data-bind="hero.lead">${esc(draft.hero.lead)}</textarea>
              </div>
              <div class="grid-2" style="gap:10px">
                <div class="field">
                  <label>Asosiy tugma matni</label>
                  <input class="input" data-bind="hero.primaryCta" value="${esc(draft.hero.primaryCta)}">
                </div>
                <div class="field">
                  <label>Ikkinchi tugma matni</label>
                  <input class="input" data-bind="hero.secondaryCta" value="${esc(draft.hero.secondaryCta)}">
                </div>
              </div>
              <div class="field">
                <label>Yuqori e’lon tasmasi (bo‘sh qoldirilsa ko‘rinmaydi)</label>
                <input class="input" data-bind="hero.noticeBanner" value="${esc(draft.hero.noticeBanner || '')}" placeholder="Masalan: 2026-yil 2-chorak hujjatlari qabul qilinmoqda!">
              </div>
            </div>
          </div>

          <div class="card" style="grid-column:1 / -1">
            <h3 style="font-size:15.5px;font-weight:700;margin-bottom:14px">Aloqa va ma’muriyat ma’lumotlari</h3>
            <div class="grid-2" style="gap:12px">
              <div class="field">
                <label>Manzil</label>
                <input class="input" data-bind="contact.address" value="${esc(draft.contact.address || '')}">
              </div>
              <div class="field">
                <label>Telefon raqam</label>
                <input class="input" data-bind="contact.phone" value="${esc(draft.contact.phone || '')}" placeholder="+998 90 123 45 67">
              </div>
              <div class="field">
                <label>Email</label>
                <input class="input" data-bind="contact.email" value="${esc(draft.contact.email || '')}" placeholder="info@norinim.uz">
              </div>
              <div class="field">
                <label>Telegram kanal / username</label>
                <input class="input" data-bind="contact.telegram" value="${esc(draft.contact.telegram || '')}" placeholder="@norin_im">
              </div>
              <div class="field" style="grid-column:1 / -1">
                <label>Ma’muriyat ish vaqti va qisqa izoh</label>
                <input class="input" data-bind="contact.leadershipNote" value="${esc(draft.contact.leadershipNote || '')}">
              </div>
            </div>
          </div>
        </div>
      `;
    } else if (studioTab === 'sections') {
      const pubToggles = [
        ['showHeroStats', 'Hero statistik kartalari va doiraviy diagramma'],
        ['showPillars', 'Baholashning 3 asosiy ustuni (A / B / C)'],
        ['showExplorer', `Interaktiv mezonlar katalogi (${IND.length} ta indikator)`],
        ['showProcess', '4 bosqichli shaffof baholash jarayoni'],
        ['showFaq', 'Ko‘p beriladigan savollar (FAQ)'],
        ['showAnnouncements', 'Ochiq e’lonlar bo‘limi'],
        ['showContact', 'Aloqa va manzil kartasi']
      ];
      const modToggles = [
        ['ranking', 'Reyting jadvali moduli'],
        ['criteria', 'Baholash mezonlari moduli'],
        ['announcements', 'E’lonlar markazi'],
        ['appeals', 'Murojaatlar va apellyatsiyalar'],
        ['dev_plan', 'Rivojlanish rejasi'],
        ['monitoring', 'Tizim monitoringi']
      ];
      box.innerHTML = `
        <div class="grid-2" style="gap:16px">
          <div class="card">
            <h3 style="font-size:15.5px;font-weight:700;margin-bottom:6px">Ochiq bosh sahifa bo‘limlari</h3>
            <p style="font-size:12.5px;color:var(--text-muted);margin-bottom:14px">Istalgan bo‘limni 1 klik bilan ko‘rsating yoki yashiring.</p>
            <div class="stack-v" style="gap:8px">
              ${pubToggles.map(([k, lbl]) => `
                <label style="display:flex;align-items:center;justify-content:space-between;gap:12px;padding:10px 12px;border-radius:10px;background:var(--surface-soft);cursor:pointer">
                  <span style="font-size:13.5px;font-weight:500">${esc(lbl)}</span>
                  <input type="checkbox" data-check="sections.${k}" ${draft.sections[k] !== false ? 'checked' : ''} style="width:18px;height:18px;accent-color:var(--primary)">
                </label>
              `).join('')}
            </div>
          </div>

          <div class="card">
            <h3 style="font-size:15.5px;font-weight:700;margin-bottom:6px">Ichki platforma modullari</h3>
            <p style="font-size:12.5px;color:var(--text-muted);margin-bottom:14px">Xodimlar menyusida qaysi bo‘limlar ko‘rinishini boshqaring.</p>
            <div class="stack-v" style="gap:8px">
              ${modToggles.map(([k, lbl]) => `
                <label style="display:flex;align-items:center;justify-content:space-between;gap:12px;padding:10px 12px;border-radius:10px;background:var(--surface-soft);cursor:pointer">
                  <span style="font-size:13.5px;font-weight:500">${esc(lbl)}</span>
                  <input type="checkbox" data-check="modules.${k}" ${draft.modules[k] !== false ? 'checked' : ''} style="width:18px;height:18px;accent-color:var(--primary)">
                </label>
              `).join('')}
            </div>

            <div style="margin-top:16px;padding:12px;border-radius:12px;border:1px solid var(--border);background:var(--surface-soft)">
              <label style="display:flex;align-items:center;justify-content:space-between;gap:12px;cursor:pointer">
                <div>
                  <div style="font-size:13.5px;font-weight:700;color:var(--danger)">Texnik tanaffus (Maintenance mode)</div>
                  <div style="font-size:12px;color:var(--text-muted)">Yoqilsa, oddiy foydalanuvchilar texnik tanaffus xabarini ko‘radi. Owner doim kira oladi.</div>
                </div>
                <input type="checkbox" data-check="modules.maintenanceMode" ${draft.modules.maintenanceMode ? 'checked' : ''} style="width:18px;height:18px;accent-color:var(--danger)">
              </label>
              <div class="field" style="margin-top:10px">
                <label>Texnik tanaffus xabari</label>
                <input class="input" data-bind="modules.maintenanceMessage" value="${esc(draft.modules.maintenanceMessage || '')}">
              </div>
            </div>
          </div>
        </div>
      `;
    } else if (studioTab === 'theme') {
      box.innerHTML = `
        <div class="grid-2" style="gap:16px">
          <div class="card">
            <h3 style="font-size:15.5px;font-weight:700;margin-bottom:6px">Asosiy urg‘u rangi (Accent Color)</h3>
            <p style="font-size:12.5px;color:var(--text-muted);margin-bottom:14px">Tanlangan rang darhol butun platformada jonli aks etadi.</p>
            <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(135px,1fr));gap:8px;margin-bottom:14px">
              ${Object.entries(ACCENT_PRESETS).map(([key, p]) => `
                <button type="button" class="btn btn-secondary" data-accent-preset="${key}" style="justify-content:flex-start;gap:8px;padding:9px 10px;${draft.theme.accentPreset === key ? 'border-color:var(--primary);box-shadow:0 0 0 2px var(--primary-glow)' : ''}">
                  <span style="width:16px;height:16px;border-radius:99px;background:${p.hex};flex-shrink:0"></span>
                  <span style="font-size:12.5px">${esc(p.label)}</span>
                </button>
              `).join('')}
            </div>
            <div class="grid-2" style="gap:10px">
              <div class="field">
                <label>Maxsus rang (Hex)</label>
                <div style="display:flex;gap:8px;align-items:center">
                  <input type="color" id="ow-color-picker" value="${esc(draft.theme.accent || '#2563eb')}" style="width:44px;height:38px;border:none;border-radius:8px;cursor:pointer;background:transparent">
                  <input class="input" id="ow-color-hex" value="${esc(draft.theme.accent || '#2563eb')}">
                </div>
              </div>
              <div class="field">
                <label>Karta burchak yumshoqligi (${draft.theme.radius || 16}px)</label>
                <input type="range" id="ow-radius-range" min="8" max="24" step="2" value="${Number(draft.theme.radius || 16)}" style="width:100%;margin-top:8px;accent-color:var(--primary)">
              </div>
            </div>
          </div>

          <div class="card">
            <h3 style="font-size:15.5px;font-weight:700;margin-bottom:6px">Kengaytirilgan dizayn (Ixtiyoriy CSS)</h3>
            <p style="font-size:12.5px;color:var(--text-muted);margin-bottom:10px">Qo‘shimcha stil qoidalari kerak bo‘lsa shu yerga yozishingiz mumkin.</p>
            <textarea class="input" rows="8" data-bind="theme.customCss" style="font-family:monospace;font-size:12.5px" placeholder="/* Masalan: .pub-hero-title { letter-spacing: -0.04em; } */">${esc(draft.theme.customCss || '')}</textarea>
          </div>
        </div>
      `;
    } else if (studioTab === 'faq') {
      box.innerHTML = `
        <div class="card">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:14px;flex-wrap:wrap">
            <div>
              <h3 style="font-size:15.5px;font-weight:700">Ochiq sahifa savol-javoblari (FAQ)</h3>
              <p style="font-size:12.5px;color:var(--text-muted);margin-top:2px">Bosh sahifada ko‘rinadigan savol va javoblarni istalgancha tahrirlang.</p>
            </div>
            <button type="button" class="btn btn-secondary btn-sm" id="ow-add-faq">${icon('plus', 14)} Savol qo‘shish</button>
          </div>
          <div class="stack-v" style="gap:12px">
            ${draft.faq.map((f, idx) => `
              <div style="padding:12px;border-radius:12px;background:var(--surface-soft);border:1px solid var(--border)">
                <div style="display:flex;gap:8px;align-items:center;margin-bottom:8px">
                  <span class="badge badge-neutral">#${idx + 1}</span>
                  <input class="input" data-faq-q="${idx}" value="${esc(f.q)}" placeholder="Savol matni…" style="flex:1">
                  <button type="button" class="btn btn-ghost btn-sm" data-faq-del="${idx}" style="color:var(--danger)" ${draft.faq.length <= 1 ? 'disabled' : ''}>${icon('trash-2', 14)}</button>
                </div>
                <textarea class="input" rows="2" data-faq-a="${idx}" placeholder="Javob matni…">${esc(f.a)}</textarea>
              </div>
            `).join('')}
          </div>
        </div>
      `;
    } else if (studioTab === 'system') {
      box.innerHTML = `
        <div class="grid-2" style="gap:16px">
          <div class="card">
            <h3 style="font-size:15.5px;font-weight:700;margin-bottom:12px">Barcha bo‘limlarga tezkor o‘tish</h3>
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">
              <button type="button" class="btn btn-secondary" data-ow-nav="criteria">${icon('book-open', 15)} Ballar & Mezonlar</button>
              <button type="button" class="btn btn-secondary" data-ow-nav="admin">${icon('users', 15)} Foydalanuvchilar</button>
              <button type="button" class="btn btn-secondary" data-ow-nav="announcements">${icon('megaphone', 15)} E’lonlar</button>
              <button type="button" class="btn btn-secondary" data-ow-nav="reviews">${icon('check-circle', 15)} Tasdiqlash markazi</button>
              <button type="button" class="btn btn-secondary" data-ow-nav="appeals">${icon('message-square', 15)} Murojaatlar</button>
              <button type="button" class="btn btn-secondary" data-ow-nav="monitoring">${icon('activity', 15)} Monitoring</button>
              <button type="button" class="btn btn-secondary" data-ow-nav="analytics">${icon('bar-chart-3', 15)} Statistika</button>
              <button type="button" class="btn btn-secondary" data-ow-nav="reports">${icon('file-text', 15)} Hisobotlar</button>
            </div>
          </div>

          <div class="card">
            <h3 style="font-size:15.5px;font-weight:700;margin-bottom:6px">Zaxira nusxa (JSON Eksport / Import)</h3>
            <p style="font-size:12.5px;color:var(--text-muted);margin-bottom:14px">Sayt sozlamalarini faylga saqlang yoki boshqa qurilmaga ko‘chiring.</p>
            <div style="display:flex;gap:8px;flex-wrap:wrap">
              <button type="button" class="btn btn-secondary" id="ow-export-json">${icon('download', 15)} JSON yuklab olish</button>
              <label class="btn btn-secondary" style="cursor:pointer">
                ${icon('upload-cloud', 15)} JSON yuklash
                <input type="file" id="ow-import-json" accept="application/json,.json" style="display:none">
              </label>
            </div>
            <div style="margin-top:14px;padding:10px 12px;border-radius:10px;background:var(--surface-soft);font-size:12px;color:var(--text-muted);line-height:1.5">
              <b>Maxfiylik kafolati:</b> <code>owner</code> akkaunti foydalanuvchilar ro‘yxati, reyting, monitoring, kirish tarixi va ochiq sahifada hech qachon ko‘rinmaydi.
            </div>
          </div>
        </div>
      `;
    }

    bindTabInputs();
  }

  function setPath(obj, path, val) {
    const [a, b] = path.split('.');
    if (!obj[a]) obj[a] = {};
    obj[a][b] = val;
  }

  function bindTabInputs() {
    $$('[data-bind]').forEach(inp => {
      inp.oninput = () => setPath(draft, inp.dataset.bind, inp.value);
    });
    $$('[data-check]').forEach(cb => {
      cb.onchange = () => setPath(draft, cb.dataset.check, cb.checked);
    });
    $$('[data-accent-preset]').forEach(btn => {
      btn.onclick = () => {
        const key = btn.dataset.accentPreset;
        const p = ACCENT_PRESETS[key];
        if (!p) return;
        draft.theme.accentPreset = key;
        draft.theme.accent = p.hex;
        applySiteConfig(draft);
        renderTabBody();
      };
    });
    const cp = $('#ow-color-picker');
    const ch = $('#ow-color-hex');
    if (cp && ch) {
      cp.oninput = () => {
        ch.value = cp.value;
        draft.theme.accent = cp.value;
        draft.theme.accentPreset = 'custom';
        applySiteConfig(draft);
      };
      ch.oninput = () => {
        if (/^#[0-9a-f]{6}$/i.test(ch.value.trim())) {
          cp.value = ch.value.trim();
          draft.theme.accent = ch.value.trim();
          draft.theme.accentPreset = 'custom';
          applySiteConfig(draft);
        }
      };
    }
    const rr = $('#ow-radius-range');
    if (rr) {
      rr.oninput = () => {
        draft.theme.radius = Number(rr.value);
        const lbl = rr.closest('.field')?.querySelector('label');
        if (lbl) lbl.textContent = `Karta burchak yumshoqligi (${draft.theme.radius}px)`;
        applySiteConfig(draft);
      };
    }
    $$('[data-faq-q]').forEach(inp => {
      inp.oninput = () => { draft.faq[Number(inp.dataset.faqQ)].q = inp.value; };
    });
    $$('[data-faq-a]').forEach(inp => {
      inp.oninput = () => { draft.faq[Number(inp.dataset.faqA)].a = inp.value; };
    });
    $$('[data-faq-del]').forEach(btn => {
      btn.onclick = () => {
        if (draft.faq.length <= 1) return;
        draft.faq.splice(Number(btn.dataset.faqDel), 1);
        renderTabBody();
      };
    });
    const addFaq = $('#ow-add-faq');
    if (addFaq) {
      addFaq.onclick = () => {
        draft.faq.push({ q: 'Yangi savol', a: 'Javob matni…' });
        renderTabBody();
      };
    }
    $$('[data-ow-nav]').forEach(btn => {
      btn.onclick = () => ctx.navigate(btn.dataset.owNav);
    });
    const expBtn = $('#ow-export-json');
    if (expBtn) {
      expBtn.onclick = () => {
        const blob = new Blob([JSON.stringify(draft, null, 2)], { type: 'application/json' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = 'norin-im-site-config.json';
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 1000);
        toast('Sozlamalar JSON faylga eksport qilindi.', 'success');
      };
    }
    const impInp = $('#ow-import-json');
    if (impInp) {
      impInp.onchange = async () => {
        const file = impInp.files?.[0];
        if (!file) return;
        try {
          const parsed = JSON.parse(await file.text());
          draft = applySiteConfig(parsed);
          renderView();
          toast('JSON yuklandi. Saqlash tugmasini bosing.', 'info');
        } catch {
          toast('JSON fayl formati noto‘g‘ri.', 'error');
        }
      };
    }
  }

  function bindTopActions() {
    $$('[data-ow-tab]').forEach(btn => {
      btn.onclick = () => {
        studioTab = btn.dataset.owTab;
        $$('[data-ow-tab]').forEach(b => b.classList.toggle('active', b.dataset.owTab === studioTab));
        syncLiquidPills(el);
        renderTabBody();
      };
    });
    const critBtn = $('#ow-goto-criteria');
    if (critBtn) critBtn.onclick = () => ctx.navigate('criteria');

    const resetBtn = $('#ow-reset-btn');
    if (resetBtn) {
      resetBtn.onclick = async () => {
        const ok = await confirmDialog({
          title: 'Standart sozlamalarga qaytarish',
          message: 'Barcha brending, rang va ochiq sahifa matnlari asl holatiga qaytarilsinmi?',
          confirmText: 'Ha, qaytarish',
          danger: true
        });
        if (!ok) return;
        draft = resetSiteConfig();
        renderView();
        toast('Standart holat tiklandi. Saqlash tugmasini bosing.', 'info');
      };
    }

    const saveBtn = $('#ow-save-btn');
    if (saveBtn) {
      saveBtn.onclick = async () => {
        saving = true;
        renderView();
        try {
          const applied = applySiteConfig(draft);
          const res = await api.saveSiteConfig(applied);
          toast(
            res?.localOnly
              ? 'Sozlamalar lokal saqlandi! Supabase bazasiga yozish uchun v16 SQL migratsiyasini ishga tushiring.'
              : 'Saytning barcha sozlamalari muvaffaqiyatli saqlandi!',
            'success'
          );
        } catch (err) {
          toast(err.message || 'Saqlashda xatolik yuz berdi.', 'error');
        } finally {
          saving = false;
          renderView();
        }
      };
    }
  }

  renderView();
}

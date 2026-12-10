// E'lonlar (Internal & Public Announcements) + Director Publication & Homepage Editor V10
import { SITE_CONFIG, applySiteConfig } from '../config.js';
import { api } from '../api.js';
import { icon } from '../icons.js';
import {
  $,
  $$,
  esc,
  toast,
  openModal,
  openDetailDrawer,
  closeModal,
  confirmDialog,
  emptyStateHtml,
  formatDateTimeTashkent
} from '../ui.js';
import { syncLiquidPills } from '../motion.js';

let annFilter = { status: 'all', search: '' };

export function resetAnnouncementsViewState() {
  annFilter = { status: 'all', search: '' };
}

const AUDIENCE_LABELS = {
  all: 'Barcha xodimlar',
  teachers: 'Pedagoglar',
  reviewers: 'Mas’ul baholovchilar',
  leadership: 'Rahbariyat va IT',
  public: 'Ommaviy (Bosh sahifa)'
};

const PRIORITY_LABELS = {
  normal: ['Oddiy', 'badge-neutral'],
  important: ['Muhim', 'badge-warning'],
  urgent: ['Shoshilinch', 'badge-error']
};

const STATUS_LABELS = {
  draft: ['Qoralama', 'badge-neutral'],
  published: ['Chop etilgan', 'badge-success'],
  archived: ['Arxivlangan', 'badge-neutral']
};

export function renderAnnouncements(el, ctx) {
  const { me, announcements } = ctx;
  const isDirector = me.role === 'director' || me.role === 'owner';
  const available = announcements?.available !== false;
  const rows = announcements?.rows || [];

  if (!available) {
    el.innerHTML = `
      <div class="stack-v">
        <div class="page-header">
          <div>
            <h1 class="page-title">E’lonlar</h1>
            <p class="page-desc">Maktab ichki va ommaviy e’lonlari markazi</p>
          </div>
          <div class="page-actions">
            <button type="button" class="btn btn-secondary" id="ann-refresh">${icon('refresh-cw', 15)} Tekshirish</button>
          </div>
        </div>
        <div class="card">
          ${emptyStateHtml({
            iconName: 'megaphone',
            title: 'V10 E’lonlar migratsiyasi hali qo‘llanmagan',
            desc: 'E’lonlar va ommaviy bosh sahifa muharriri ishlashi uchun Supabase SQL Editor’da supabase/migrations/20261128_v10_platform_upgrade.sql migratsiyasini ishga tushiring.'
          })}
        </div>
      </div>
    `;
    $('#ann-refresh').onclick = () => ctx.refresh();
    return;
  }

  el.innerHTML = `
    <div class="stack-v">
      <div class="page-header">
        <div>
          <h1 class="page-title">E’lonlar va xabarnomalar</h1>
          <p class="page-desc">${isDirector ? 'Ichki e’lonlar va ommaviy bosh sahifa nashrlarini boshqarish.' : 'Maktab rahbariyati tomonidan yuborilgan rasmiy e’lonlar.'}</p>
        </div>
        <div class="page-actions">
          ${isDirector ? `
            <button type="button" class="btn btn-secondary" id="ann-home-cfg">${icon('globe', 15)} Bosh sahifa sozlamalari</button>
            <button type="button" class="btn btn-primary" id="ann-new-btn">${icon('plus', 15)} Yangi e’lon</button>
          ` : `
            <button type="button" class="btn btn-secondary" id="ann-refresh-btn">${icon('refresh-cw', 15)} Yangilash</button>
          `}
        </div>
      </div>

      <div class="card">
        <div class="filter-bar">
          <div class="filter-controls">
            <div class="input-icon-wrap" style="min-width:210px;max-width:320px;flex:1">
              <span class="input-leading">${icon('search', 15)}</span>
              <input id="ann-search" class="input has-leading" type="search" value="${esc(annFilter.search)}" placeholder="Sarlavha yoki matn bo‘yicha…">
            </div>
            ${isDirector ? `
              <div class="tabs-pill">
                <button type="button" class="tab-btn ${annFilter.status === 'all' ? 'active' : ''}" data-ast="all">Barchasi</button>
                <button type="button" class="tab-btn ${annFilter.status === 'published' ? 'active' : ''}" data-ast="published">Chop etilgan</button>
                <button type="button" class="tab-btn ${annFilter.status === 'draft' ? 'active' : ''}" data-ast="draft">Qoralama</button>
                <button type="button" class="tab-btn ${annFilter.status === 'archived' ? 'active' : ''}" data-ast="archived">Arxiv</button>
              </div>
            ` : ''}
          </div>
          <span id="ann-count" style="font-size:12.5px;color:var(--text-muted)"></span>
        </div>

        <div id="ann-list-zone"></div>
      </div>
    </div>
  `;

  function drawList() {
    const q = annFilter.search.trim().toLowerCase();
    const filtered = rows.filter(a => {
      if (isDirector && annFilter.status !== 'all' && a.status !== annFilter.status) return false;
      if (q && !`${a.title} ${a.body} ${a.author_name || ''}`.toLowerCase().includes(q)) return false;
      return true;
    });
    $('#ann-count').textContent = `${filtered.length} ta e’lon`;
    const zone = $('#ann-list-zone');

    if (filtered.length === 0) {
      zone.innerHTML = emptyStateHtml({
        iconName: 'megaphone',
        title: 'E’lonlar mavjud emas',
        desc: isDirector ? 'Yangi e’lon yaratish uchun yuqoridagi tugmani bosing.' : 'Hozircha siz uchun faol e’lonlar yo‘q.'
      });
      return;
    }

    zone.innerHTML = `
      <div class="stack-v" style="gap:10px">
        ${filtered.map(a => {
          const [prioLbl, prioCls] = PRIORITY_LABELS[a.priority] || PRIORITY_LABELS.normal;
          const [stLbl, stCls] = STATUS_LABELS[a.status] || STATUS_LABELS.draft;
          return `
            <div class="card card-compact card-interactive" data-open-ann="${a.id}" style="box-shadow:none">
              <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:12px;flex-wrap:wrap">
                <div style="min-width:0;flex:1">
                  <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-bottom:6px">
                    <span class="badge ${prioCls}">${prioLbl}</span>
                    ${isDirector ? `<span class="badge ${stCls}">${stLbl}</span>` : ''}
                    ${a.is_public ? `<span class="badge badge-primary">${icon('globe', 11)} Bosh sahifada</span>` : ''}
                    <span class="badge badge-neutral">${esc(AUDIENCE_LABELS[a.audience] || a.audience)}</span>
                  </div>
                  <h3 style="font-size:15.5px;font-weight:700;color:var(--text);margin-bottom:4px">${esc(a.title)}</h3>
                  <p style="font-size:13px;color:var(--text-2);margin:0;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden">${esc(a.body)}</p>
                  <div style="font-size:11.5px;color:var(--text-muted);margin-top:8px">
                    ${esc(a.author_name || 'Rahbariyat')} · ${formatDateTimeTashkent(a.publish_at || a.created_at)}
                    ${a.expires_at ? ` · Muddat: ${formatDateTimeTashkent(a.expires_at)}` : ''}
                  </div>
                </div>
                ${isDirector ? `
                  <div style="display:flex;gap:6px;flex-shrink:0" onclick="event.stopPropagation()">
                    <button type="button" class="btn btn-secondary btn-sm" data-edit-ann="${a.id}">${icon('edit-3', 14)} Tahrirlash</button>
                    <button type="button" class="btn btn-danger btn-sm btn-icon" data-del-ann="${a.id}" aria-label="O‘chirish">${icon('trash-2', 14)}</button>
                  </div>
                ` : ''}
              </div>
            </div>
          `;
        }).join('')}
      </div>
    `;

    $$('[data-open-ann]', zone).forEach(card => {
      card.onclick = () => {
        const a = rows.find(x => x.id === Number(card.dataset.openAnn));
        if (!a) return;
        const [prioLbl, prioCls] = PRIORITY_LABELS[a.priority] || PRIORITY_LABELS.normal;
        openDetailDrawer({
          title: a.title,
          subtitle: `${a.author_name || 'Rahbariyat'} · ${formatDateTimeTashkent(a.publish_at || a.created_at)}`,
          bodyHtml: `
            <div class="stack-v" style="gap:14px">
              <div style="display:flex;gap:6px;flex-wrap:wrap">
                <span class="badge ${prioCls}">${prioLbl}</span>
                <span class="badge badge-neutral">${esc(AUDIENCE_LABELS[a.audience] || a.audience)}</span>
                ${a.is_public ? `<span class="badge badge-primary">Ommaviy</span>` : ''}
              </div>
              <div style="font-size:14px;line-height:1.65;color:var(--text);white-space:pre-line">${esc(a.body)}</div>
              ${a.expires_at ? `<div style="font-size:12px;color:var(--text-muted)">Amal qilish muddati: <b>${formatDateTimeTashkent(a.expires_at)}</b></div>` : ''}
            </div>
          `
        });
      };
    });

    if (isDirector) {
      $$('[data-edit-ann]', zone).forEach(btn => {
        btn.onclick = e => {
          e.stopPropagation();
          const a = rows.find(x => x.id === Number(btn.dataset.editAnn));
          if (a) openAnnouncementEditor(a, ctx);
        };
      });
      $$('[data-del-ann]', zone).forEach(btn => {
        btn.onclick = async e => {
          e.stopPropagation();
          const ok = await confirmDialog({
            title: 'E’lonni o‘chirish',
            message: 'Ushbu e’lon butunlay o‘chiriladi. Davom etasizmi?',
            confirmText: 'O‘chirish',
            danger: true
          });
          if (!ok) return;
          try {
            await api.deleteAnnouncement(Number(btn.dataset.delAnn));
            toast('E’lon o‘chirildi.', 'success');
            await ctx.refresh();
          } catch (err) {
            toast(err.message, 'error');
          }
        };
      });
    }
  }

  $('#ann-search').oninput = e => { annFilter.search = e.target.value; drawList(); };
  $$('[data-ast]').forEach(btn => {
    btn.onclick = () => {
      annFilter.status = btn.dataset.ast;
      $$('[data-ast]').forEach(b => b.classList.toggle('active', b.dataset.ast === annFilter.status));
      syncLiquidPills(el);
      drawList();
    };
  });

  if ($('#ann-refresh-btn')) $('#ann-refresh-btn').onclick = () => ctx.refresh();
  if ($('#ann-new-btn')) $('#ann-new-btn').onclick = () => openAnnouncementEditor(null, ctx);
  if ($('#ann-home-cfg')) $('#ann-home-cfg').onclick = () => openPublicHomepageEditor(ctx);

  syncLiquidPills(el);
  drawList();
}

function openAnnouncementEditor(existing, ctx) {
  const item = existing || { title: '', body: '', audience: 'all', priority: 'normal', status: 'draft', is_public: false, expires_at: '' };
  const expVal = item.expires_at ? String(item.expires_at).slice(0, 10) : '';

  openModal({
    title: existing ? 'E’lonni tahrirlash' : 'Yangi e’lon yaratish',
    subtitle: 'Qoralama sifatida saqlashingiz, ko‘rib chiqishingiz yoki darhol chop etishingiz mumkin.',
    size: 'lg',
    bodyHtml: `
      <form id="ann-form" class="stack-v" style="gap:14px">
        <div class="field">
          <label for="af-title">Sarlavha</label>
          <input id="af-title" class="input" type="text" value="${esc(item.title)}" maxlength="200" placeholder="Masalan: Choraklik hujjatlarni topshirish tartibi" required>
        </div>
        <div class="field">
          <label for="af-body">E’lon matni</label>
          <textarea id="af-body" class="input" rows="5" maxlength="4000" placeholder="Batafsil ma’lumot…" required>${esc(item.body)}</textarea>
        </div>
        <div class="grid-3">
          <div class="field">
            <label for="af-aud">Auditoriya</label>
            <select id="af-aud" class="input">
              ${Object.entries(AUDIENCE_LABELS).map(([k, v]) => `<option value="${k}" ${item.audience === k ? 'selected' : ''}>${esc(v)}</option>`).join('')}
            </select>
          </div>
          <div class="field">
            <label for="af-prio">Muhimlik darajasi</label>
            <select id="af-prio" class="input">
              <option value="normal" ${item.priority === 'normal' ? 'selected' : ''}>Oddiy</option>
              <option value="important" ${item.priority === 'important' ? 'selected' : ''}>Muhim</option>
              <option value="urgent" ${item.priority === 'urgent' ? 'selected' : ''}>Shoshilinch</option>
            </select>
          </div>
          <div class="field">
            <label for="af-exp">Tugash sanasi (ixtiyoriy)</label>
            <input id="af-exp" class="input" type="date" value="${esc(expVal)}">
          </div>
        </div>
        <label style="display:flex;align-items:center;gap:10px;padding:10px 12px;border-radius:10px;background:var(--surface-soft);cursor:pointer;font-size:13px">
          <input id="af-pub" type="checkbox" ${item.is_public ? 'checked' : ''}>
          <span><b>Ommaviy bosh sahifada ko‘rsatish</b> (tizimga kirmagan tashrif buyuruvchilarga ham ko‘rinadi)</span>
        </label>
      </form>
    `,
    footerHtml: `
      <button type="button" class="btn btn-secondary" id="af-draft">Qoralama saqlash</button>
      ${existing?.status === 'published' ? `<button type="button" class="btn btn-secondary" id="af-arch">${icon('archive', 14)} Arxivlash</button>` : ''}
      <button type="button" class="btn btn-primary" id="af-publish">${icon('send', 14)} Chop etish</button>
    `,
    onMount: panel => {
      let saving = false;
      const save = async status => {
        if (saving) return;
        const title = panel.querySelector('#af-title').value.trim();
        const body = panel.querySelector('#af-body').value.trim();
        if (title.length < 3) return toast('Sarlavha kamida 3 ta belgidan iborat bo‘lishi kerak.', 'warning');
        const expDate = panel.querySelector('#af-exp').value;
        saving = true;
        const btns = [panel.querySelector('#af-draft'), panel.querySelector('#af-publish'), panel.querySelector('#af-arch')].filter(Boolean);
        btns.forEach(b => { b.disabled = true; });
        try {
          await api.upsertAnnouncement({
            id: existing?.id || null,
            title,
            body,
            audience: panel.querySelector('#af-aud').value,
            priority: panel.querySelector('#af-prio').value,
            status,
            is_public: panel.querySelector('#af-pub').checked,
            expires_at: expDate ? `${expDate}T23:59:59Z` : null
          });
          toast(status === 'published' ? 'E’lon chop etildi.' : (status === 'archived' ? 'E’lon arxivlandi.' : 'Qoralama saqlandi.'), 'success');
          closeModal(true);
          await ctx.refresh();
        } catch (err) {
          toast(err.message, 'error');
          btns.forEach(b => { b.disabled = false; });
        } finally {
          saving = false;
        }
      };
      panel.querySelector('#af-draft').onclick = () => save('draft');
      panel.querySelector('#af-publish').onclick = () => save('published');
      const arch = panel.querySelector('#af-arch');
      if (arch) arch.onclick = () => save('archived');
    }
  });
}

async function openPublicHomepageEditor(ctx) {
  const cur = await api.fetchPublicHomepageData();
  const cfg = cur.config || {};
  openModal({
    title: 'Ommaviy bosh sahifa ma’lumotlari',
    subtitle: 'Faqat tasdiqlangan rasmiy ma’lumotlarni kiriting. Bo‘sh maydonlar bosh sahifada ko‘rsatilmaydi.',
    size: 'lg',
    bodyHtml: `
      <div class="stack-v" style="gap:12px">
        <div class="field">
          <label for="hc-name">Maktab nomi</label>
          <input id="hc-name" class="input" type="text" value="${esc(cfg.school_name || 'Norin tuman ixtisoslashtirilgan maktabi')}">
        </div>
        <div class="field">
          <label for="hc-tag">Qisqa shior / sarlavha osti</label>
          <input id="hc-tag" class="input" type="text" value="${esc(cfg.tagline || '')}">
        </div>
        <div class="field">
          <label for="hc-intro">Maktab haqida kirish matni</label>
          <textarea id="hc-intro" class="input" rows="3">${esc(cfg.intro || '')}</textarea>
        </div>
        <div class="grid-3">
          <div class="field">
            <label for="hc-addr">Manzil (ixtiyoriy)</label>
            <input id="hc-addr" class="input" type="text" value="${esc(cfg.address || '')}" placeholder="Masalan: Norin tumani…">
          </div>
          <div class="field">
            <label for="hc-phone">Telefon (ixtiyoriy)</label>
            <input id="hc-phone" class="input" type="text" value="${esc(cfg.phone || '')}" placeholder="+998…">
          </div>
          <div class="field">
            <label for="hc-email">Email (ixtiyoriy)</label>
            <input id="hc-email" class="input" type="email" value="${esc(cfg.email || '')}" placeholder="info@…">
          </div>
        </div>
        <div class="field">
          <label for="hc-lead">Rahbariyat eslatmasi (ixtiyoriy)</label>
          <input id="hc-lead" class="input" type="text" value="${esc(cfg.leadership_note || '')}">
        </div>
      </div>
    `,
    footerHtml: `
      <button type="button" class="btn btn-secondary" id="hc-cancel">Bekor qilish</button>
      <button type="button" class="btn btn-primary" id="hc-save">Saqlash</button>
    `,
    onMount: panel => {
      panel.querySelector('#hc-cancel').onclick = () => closeModal(true);
      panel.querySelector('#hc-save').onclick = async () => {
        const payload = {
          school_name: panel.querySelector('#hc-name').value.trim(),
          tagline: panel.querySelector('#hc-tag').value.trim(),
          intro: panel.querySelector('#hc-intro').value.trim(),
          address: panel.querySelector('#hc-addr').value.trim(),
          phone: panel.querySelector('#hc-phone').value.trim(),
          email: panel.querySelector('#hc-email').value.trim(),
          leadership_note: panel.querySelector('#hc-lead').value.trim()
        };
        try {
          await api.updatePublicHomepageConfig(payload);
          const mergedSite = {
            ...SITE_CONFIG,
            brand: { ...(SITE_CONFIG.brand || {}), schoolName: payload.school_name || SITE_CONFIG.brand?.schoolName },
            hero: { ...(SITE_CONFIG.hero || {}), tagline: payload.tagline, lead: payload.intro },
            contact: { ...(SITE_CONFIG.contact || {}), address: payload.address, phone: payload.phone, email: payload.email, leadershipNote: payload.leadership_note }
          };
          await api.saveSiteConfig(mergedSite).catch(() => {});
          applySiteConfig(mergedSite);
          toast('Bosh sahifa ma’lumotlari yangilandi.', 'success');
          closeModal(true);
        } catch (err) {
          toast(err.message, 'error');
        }
      };
    }
  });
}

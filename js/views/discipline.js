// D1 — Ijro intizomi (+ / - ballar boshqaruvi va tarixi)
import { DISCIPLINE_RULES } from '../config.js';
import { api } from '../api.js';
import { icon } from '../icons.js';
import { $, esc, toast, confirmDialog, formatDateTimeTashkent, emptyStateHtml } from '../ui.js';

function canReviewerUseDept(me, dept) {
  if (!me) return false;
  if (me.role === 'owner' || me.role === 'director') return true;
  if (me.role !== 'reviewer') return false;
  const ctx = `${me.login || ''} ${me.name || ''} ${me.subject || ''}`.toLowerCase();
  const d = `${dept.id || ''} ${dept.name || ''}`.toLowerCase();
  if (d.includes('kadr')) return ctx.includes('kadr');
  if (d.includes('xib')) return ctx.includes('xib') || ctx.includes('xo‘jalik') || ctx.includes('xojalik');
  if (d.includes('mmib')) return ctx.includes('mmib') || ctx.includes('ma’naviy') || ctx.includes('manaviy');
  if (d.includes('oib') || d.includes('o‘ib')) return ctx.includes('oib') || ctx.includes('o‘ib') || ctx.includes('metodist');
  if (d.includes('kutub')) return ctx.includes('kutub') || ctx.includes('axborot-resurs');
  if (d.includes('sinf')) return ctx.includes('mmib') || ctx.includes('oib') || ctx.includes('o‘ib');
  return true;
}

export function renderDiscipline(el, ctx) {
  const me = ctx.me;
  const allDepts = (DISCIPLINE_RULES || []).filter(d => d.active !== false);
  const activeDepts = allDepts.filter(d => canReviewerUseDept(me, d));
  const canGive = ['owner', 'director', 'reviewer'].includes(me.role) && activeDepts.length > 0;
  const teachers = (ctx.users || [])
    .filter(u => u.role === 'teacher' && u.active)
    .sort((a, b) => a.name.localeCompare(b.name));
  const userMap = new Map((ctx.users || []).map(u => [u.id, u]));
  const allRows = ctx.disciplineScores || [];
  const rows = ['owner', 'director', 'reviewer'].includes(me.role) ? allRows : allRows.filter(r => r.uid === me.id);

  const myTotal = rows.reduce((s, r) => s + Number(r.pts || 0), 0);
  const posCount = rows.filter(r => Number(r.pts) > 0).length;
  const negCount = rows.filter(r => Number(r.pts) < 0).length;

  el.innerHTML = `
    <div class="stack-v">
      <div class="page-header">
        <div>
          <h1 class="page-title">D1 — Ijro intizomi (± ballar)</h1>
          <p class="page-desc">
            ${canGive
              ? 'Mas’ul bo‘limlar (Kadrlar, XIBDO‘, MMIBDO‘, O‘IBDO‘, Kutubxona) tomonidan o‘qituvchilarga + rag‘bat yoki − jarima ballari qo‘yish.'
              : 'Maktab bo‘limlari tomonidan sizga qo‘yilgan barcha + va − ijro intizomi ballari.'}
          </p>
        </div>
        <div class="page-actions">
          <button type="button" class="btn btn-secondary" id="d1-refresh">${icon('refresh-cw', 15)} Yangilash</button>
        </div>
      </div>

      <div class="kpi-grid">
        <div class="kpi-card">
          <div class="kpi-top"><span class="kpi-label">${canGive ? 'Jami D1 yozuvlari' : 'Mening jami D1 balim'}</span><span class="kpi-icon primary">${icon('shield', 16)}</span></div>
          <div class="kpi-value-row"><span class="kpi-value">${canGive ? rows.length : (myTotal > 0 ? `+${Math.round(myTotal * 100) / 100}` : Math.round(myTotal * 100) / 100)}</span><span class="kpi-unit">${canGive ? 'ta' : 'ball'}</span></div>
        </div>
        <div class="kpi-card">
          <div class="kpi-top"><span class="kpi-label">Rag‘bat (+ ballar)</span><span class="kpi-icon success">${icon('plus', 16)}</span></div>
          <div class="kpi-value-row"><span class="kpi-value">${posCount}</span><span class="kpi-unit">ta</span></div>
        </div>
        <div class="kpi-card">
          <div class="kpi-top"><span class="kpi-label">Jarima (− ballar)</span><span class="kpi-icon error">${icon('alert-circle', 16)}</span></div>
          <div class="kpi-value-row"><span class="kpi-value">${negCount}</span><span class="kpi-unit">ta</span></div>
        </div>
      </div>

      ${canGive ? `
        <div class="card">
          <div class="card-head">
            <div>
              <div class="card-title">Yangi D1 ball qo‘shish / ayirish</div>
              <div class="card-sub">Kiritilgan ball darhol o‘qituvchi reytingiga (A + B + C + D1) ta’sir qiladi</div>
            </div>
          </div>
          <div class="card-body">
            <form id="d1-form" class="stack-v" style="gap:14px">
              <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:12px">
                <div class="field">
                  <label for="d1-uid">O‘qituvchi *</label>
                  <select id="d1-uid" class="input" required>
                    <option value="">Pedagogni tanlang…</option>
                    ${teachers.map(t => `<option value="${t.id}">${esc(t.name)} (${esc(t.subject || '—')})</option>`).join('')}
                  </select>
                </div>
                <div class="field">
                  <label for="d1-dept">Mas’ul bo‘lim (D1) *</label>
                  <select id="d1-dept" class="input" required>
                    ${activeDepts.map(d => `<option value="${esc(d.id)}" data-name="${esc(d.name)}" data-max="${d.max}">${esc(d.name)} (±${d.max})</option>`).join('')}
                  </select>
                </div>
                <div class="field">
                  <label for="d1-sign">Amal turi *</label>
                  <select id="d1-sign" class="input">
                    <option value="1">+ Ball qo‘shish (rag‘bat)</option>
                    <option value="-1">− Ball ayirish (intizom buzilishi)</option>
                  </select>
                </div>
                <div class="field">
                  <label for="d1-pts">Ball miqdori *</label>
                  <input id="d1-pts" class="input" type="number" step="0.5" min="0.5" max="200" value="5" required>
                </div>
              </div>
              <div class="field">
                <label for="d1-reason">Sabab / asos *</label>
                <input id="d1-reason" class="input" type="text" maxlength="500" placeholder="Masalan: Hujjatlarni o‘z vaqtida topshirgani uchun yoki darsga kechikkani uchun" required>
              </div>
              <div style="display:flex;justify-content:flex-end">
                <button type="submit" class="btn btn-primary" id="d1-submit">${icon('check', 15)} D1 ballni saqlash</button>
              </div>
            </form>
          </div>
        </div>
      ` : ''}

      <div class="card">
        <div class="card-head">
          <div>
            <div class="card-title">D1 tarixi</div>
            <div class="card-sub">Barcha qo‘shilgan va ayirilgan ijro intizomi ballari</div>
          </div>
        </div>
        ${!rows.length
          ? emptyStateHtml({ iconName: 'shield', title: 'Hozircha D1 yozuvlari yo‘q', desc: canGive ? 'Yuqoridagi forma orqali birinchi D1 ballni kiritishingiz mumkin.' : 'Sizga hali D1 bo‘yicha qo‘shimcha yoki jarima bali qo‘yilmagan.' })
          : `
            <div class="table-wrap">
              <table class="data-table">
                <thead>
                  <tr>
                    ${canGive ? '<th>Pedagog</th>' : ''}
                    <th>Bo‘lim</th>
                    <th>Ball</th>
                    <th>Sabab / izoh</th>
                    <th>Mas’ul</th>
                    <th>Sana</th>
                    ${canGive ? '<th style="width:70px"></th>' : ''}
                  </tr>
                </thead>
                <tbody>
                  ${rows.map(r => {
                    const t = userMap.get(r.uid);
                    const pts = Number(r.pts || 0);
                    const canDel = ['owner', 'director'].includes(me.role) || (r.created_by && r.created_by === me.id);
                    return `
                      <tr>
                        ${canGive ? `<td><div style="font-weight:600">${esc(t?.name || `#${r.uid}`)}</div><div style="font-size:11.5px;color:var(--text-muted)">${esc(t?.subject || '—')}</div></td>` : ''}
                        <td><span class="badge badge-neutral">${esc(r.dept_name)}</span></td>
                        <td><span class="badge ${pts > 0 ? 'badge-success' : 'badge-error'}" style="font-weight:700">${pts > 0 ? `+${pts}` : pts}</span></td>
                        <td style="max-width:300px;white-space:normal">${esc(r.reason)}</td>
                        <td style="font-size:12.5px;color:var(--text-2)">${esc(r.created_by_name || 'Ma’muriyat')}</td>
                        <td style="white-space:nowrap;font-size:12px;color:var(--text-muted)">${formatDateTimeTashkent(r.created_at)}</td>
                        ${canGive ? `<td>${canDel ? `<button type="button" class="btn btn-ghost btn-icon btn-sm" data-d1-del="${r.id}" title="O‘chirish">${icon('trash', 14)}</button>` : ''}</td>` : ''}
                      </tr>
                    `;
                  }).join('')}
                </tbody>
              </table>
            </div>
          `}
      </div>
    </div>
  `;

  $('#d1-refresh').onclick = () => ctx.refresh();

  if (canGive && $('#d1-form')) {
    $('#d1-form').onsubmit = async e => {
      e.preventDefault();
      const uid = Number($('#d1-uid').value);
      const deptSel = $('#d1-dept');
      const deptOpt = deptSel.options[deptSel.selectedIndex];
      const deptId = deptSel.value;
      const deptName = deptOpt?.dataset.name || deptOpt?.textContent || deptId;
      const sign = Number($('#d1-sign').value) || 1;
      const absPts = Math.abs(Number($('#d1-pts').value) || 0);
      const reason = ($('#d1-reason').value || '').trim();
      if (!uid) { toast('Pedagogni tanlang.', 'warning'); return; }
      if (!absPts || absPts > 200) { toast('Ball 0.5 dan 200 gacha bo‘lishi kerak.', 'warning'); return; }
      if (reason.length < 3) { toast('Sabab/izoh kiriting.', 'warning'); return; }

      const btn = $('#d1-submit');
      btn.disabled = true;
      try {
        await api.addDisciplineScore({ uid, dept_id: deptId, dept_name: deptName, pts: sign * absPts, reason });
        toast(`D1: ${sign > 0 ? '+' : '−'}${absPts} ball saqlandi!`, 'success');
        await ctx.refresh();
      } catch (err) {
        toast(err.message || 'Saqlashda xatolik.', 'error');
        btn.disabled = false;
      }
    };

    el.querySelectorAll('[data-d1-del]').forEach(btn => {
      btn.onclick = async () => {
        const id = Number(btn.dataset.d1Del);
        const ok = await confirmDialog({
          title: 'D1 yozuvini o‘chirish',
          message: 'Ushbu D1 ball yozuvi o‘chirilsinmi? Reyting avtomatik qayta hisoblanadi.',
          confirmText: 'O‘chirish',
          danger: true
        });
        if (!ok) return;
        try {
          await api.deleteDisciplineScore(id);
          toast('D1 yozuvi o‘chirildi.', 'success');
          await ctx.refresh();
        } catch (err) {
          toast(err.message || 'O‘chirishda xatolik.', 'error');
        }
      };
    });
  }
}

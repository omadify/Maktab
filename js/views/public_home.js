// Maktab Nexus — Cinematic Institutional Public Homepage
// Strictly public-safe: no private teacher rankings, scores, or private documents exposed.
import { SEC } from '../config.js';
import { api } from '../api.js';
import { icon } from '../icons.js';
import { $, esc, applyTheme, resolveTheme, formatDateUz, animateCounters } from '../ui.js';
import { isDemoMode } from '../demo.js';
import { bindPublicReveal, bindInteractiveGlass, bindScrollAwareTopbar } from '../motion.js';

export async function renderPublicHome(root, { onOpenLogin }) {
  const draw = data => {
    const isDark = resolveTheme() === 'dark';
    const cfg = data?.config || {};
    const stats = data?.stats || { indicators_count: 15, max_score: 130 };
    const announcements = data?.announcements || [];
    const schoolName = cfg.school_name || 'Norin tuman ixtisoslashtirilgan maktabi';
    const tagline = cfg.tagline || '26-AF buyruq asosidagi pedagoglar samaradorligi va reyting platformasi';
    const intro = cfg.intro || 'O‘qituvchilar salohiyati, o‘quvchilar yutuqlari va fan bo‘yicha faollikni shaffof, adolatli va hujjatlashtirilgan tarzda baholash ekotizimi.';
    const hasContact = Boolean(cfg.address || cfg.phone || cfg.email || cfg.leadership_note);

    root.innerHTML = `
      <div class="pub-shell">
        <header class="pub-nav glass-nav glass-specular" id="pub-topbar">
          <div class="pub-nav-inner">
            <div class="brand-mark">
              <div class="brand-logo">${icon('graduation-cap', 19)}</div>
              <div class="brand-text">
                <div class="brand-name">${esc(schoolName)}</div>
                <div class="brand-sub">Maktab Nexus · Rasmiy reyting tizimi</div>
              </div>
            </div>

            <div class="pub-nav-actions">
              <a href="#pub-mezon" class="btn btn-ghost btn-sm hide-xs">26-AF Tizimi</a>
              <a href="#pub-jarayon" class="btn btn-ghost btn-sm hide-xs">Baholash jarayoni</a>
              <a href="#pub-elonlar" class="btn btn-ghost btn-sm hide-xs">E’lonlar</a>
              <button type="button" class="btn btn-ghost btn-icon btn-sm" id="pub-theme-btn" title="Mavzuni almashtirish" aria-label="Mavzuni almashtirish">
                ${icon(isDark ? 'sun' : 'moon', 17)}
              </button>
              <button type="button" class="btn btn-primary btn-sm btn-pill" id="pub-login-top">
                ${icon('log-in', 15)} <span class="hide-xs">Platformaga kirish</span><span class="show-xs">Kirish</span>
              </button>
            </div>
          </div>
        </header>

        ${isDemoMode() ? `
          <div class="pub-demo-banner" role="status">
            ${icon('info', 15)}
            <span><b>Sinov (Demo) rejimi faol:</b> Barcha ko‘rsatkichlar namuna sifatida ko‘rsatilmoqda, asosiy bazaga yozilmaydi.</span>
          </div>
        ` : ''}

        <main class="pub-main">
          <!-- Cinematic Editorial Hero -->
          <section class="pub-hero" aria-labelledby="pub-hero-title">
            <div class="pub-hero-copy">
              <div class="pub-cinema-badge">
                ${icon('sparkles', 14)}
                <span>26-AF Buyruq Standarti · ${stats.max_score || 130} ballik tizim</span>
              </div>
              <h1 id="pub-hero-title" class="pub-hero-title">${esc(schoolName)}</h1>
              <p class="pub-hero-tagline">${esc(tagline)}</p>
              <p class="pub-hero-lead">${esc(intro)}</p>

              <div class="pub-hero-cta">
                <button type="button" class="btn btn-primary" id="pub-login-hero" style="min-height:46px;padding:0 22px;border-radius:14px;font-size:14.5px">
                  ${icon('log-in', 17)} Xodimlar kabinetiga kirish
                </button>
                <a href="#pub-mezon" class="btn btn-glass" style="min-height:46px;padding:0 18px;border-radius:14px">
                  Baholash tuzilmasi ${icon('chevron-down', 16)}
                </a>
              </div>
            </div>

            <div class="pub-hero-bento glass-frosted glass-specular glass-interactive">
              <div class="pub-bento-head">
                <span class="badge badge-primary">Rasmiy ko‘rsatkichlar</span>
                <span style="font-size:12px;color:var(--text-muted)">A (50) · B (30) · C (50)</span>
              </div>
              <div class="pub-stat-grid">
                <div class="pub-stat-tile glass-interactive">
                  <div class="pub-stat-val" data-count="${stats.max_score || 130}">${stats.max_score || 130}</div>
                  <div class="pub-stat-lbl">Maksimal ball</div>
                </div>
                <div class="pub-stat-tile glass-interactive">
                  <div class="pub-stat-val" data-count="${stats.indicators_count || 15}">${stats.indicators_count || 15}</div>
                  <div class="pub-stat-lbl">Tasdiqlangan indikator</div>
                </div>
                ${typeof stats.teachers_count === 'number' && stats.teachers_count > 0 ? `
                  <div class="pub-stat-tile glass-interactive">
                    <div class="pub-stat-val" data-count="${stats.teachers_count}">${stats.teachers_count}</div>
                    <div class="pub-stat-lbl">Faol pedagoglar</div>
                  </div>
                ` : `
                  <div class="pub-stat-tile glass-interactive">
                    <div class="pub-stat-val">3</div>
                    <div class="pub-stat-lbl">Asosiy yo‘nalish</div>
                  </div>
                `}
                ${typeof stats.approved_count === 'number' && stats.approved_count > 0 ? `
                  <div class="pub-stat-tile glass-interactive">
                    <div class="pub-stat-val" data-count="${stats.approved_count}">${stats.approved_count}</div>
                    <div class="pub-stat-lbl">Tasdiqlangan yutuq</div>
                  </div>
                ` : `
                  <div class="pub-stat-tile glass-interactive">
                    <div class="pub-stat-val">A4</div>
                    <div class="pub-stat-lbl">Rasmiy portfolio</div>
                  </div>
                `}
              </div>
              <div class="pub-bento-foot">
                ${icon('shield', 15)}
                <span>Shaxsiy reyting va hujjatlar faqat vakolatli maktab xodimlari uchun yopiq kabinetda ochiladi.</span>
              </div>
            </div>
          </section>

          <!-- 26-AF 3-Section Overview -->
          <section id="pub-mezon" class="pub-section pub-reveal">
            <div class="pub-section-head">
              <h2 class="pub-section-title">Baholashning uch asosiy ustuni</h2>
              <p class="pub-section-desc">Har bir pedagog faoliyati 26-AF-sonli buyruq asosida tasdiqlovchi hujjatlar bilan baholanadi.</p>
            </div>
            <div class="grid-3">
              <article class="card pub-pillar-card glass-interactive">
                <div class="pub-pillar-top">
                  <span class="badge badge-primary">A bo‘lim · 7 ta mezon</span>
                  <span class="pub-pillar-pts">${SEC.A[1]} ball</span>
                </div>
                <h3 class="pub-pillar-title">${esc(SEC.A[0])}</h3>
                <p class="pub-pillar-desc">Ilmiy daraja, malaka toifasi, xalqaro va milliy fan sertifikatlari, malaka oshirish hamda metodik ishlar.</p>
              </article>

              <article class="card pub-pillar-card glass-interactive">
                <div class="pub-pillar-top">
                  <span class="badge badge-success">B bo‘lim · 4 ta mezon</span>
                  <span class="pub-pillar-pts">${SEC.B[1]} ball</span>
                </div>
                <h3 class="pub-pillar-title">${esc(SEC.B[0])}</h3>
                <p class="pub-pillar-desc">Fan olimpiadalari g‘oliblari, o‘quvchilarning xalqaro/milliy sertifikatlari, STEAM/StartUp va sport yutuqlari.</p>
              </article>

              <article class="card pub-pillar-card glass-interactive">
                <div class="pub-pillar-top">
                  <span class="badge badge-warning">C bo‘lim · 4 ta mezon</span>
                  <span class="pub-pillar-pts">${SEC.C[1]} ball</span>
                </div>
                <h3 class="pub-pillar-title">${esc(SEC.C[0])}</h3>
                <p class="pub-pillar-desc">Sinf va choraklar bo‘yicha fan o‘zlashtirishi, tanlovlardagi ishtirok va sertifikat olgan o‘quvchilarni tayyorlash.</p>
              </article>
            </div>
          </section>

          <!-- Sticky Institutional Storytelling -->
          <section id="pub-jarayon" class="pub-section pub-reveal">
            <div class="pub-story-grid">
              <div class="pub-sticky-panel glass-frosted glass-specular">
                <span class="badge badge-primary" style="margin-bottom:12px">Shaffof ish jarayoni</span>
                <h2 class="pub-section-title" style="margin-bottom:10px">Har bir ball hujjat bilan asoslanadi</h2>
                <p style="font-size:14px;color:var(--text-2);line-height:1.65;margin:0 0 18px">
                  Maktab Nexus tizimida qo‘lda o‘zgartirish yoki noaniq baholashga yo‘l qo‘yilmaydi. Barcha mezonlar avtomatik chegara nazorati va mas’ul ekspert tasdig‘idan o‘tadi.
                </p>
                <button type="button" class="btn btn-primary btn-sm btn-pill" id="pub-login-story">
                  ${icon('log-in', 14)} Kabinetga o‘tish
                </button>
              </div>

              <div class="pub-step-list">
                <div class="card pub-step-card pub-reveal glass-interactive">
                  <div class="pub-step-num">01</div>
                  <div>
                    <h3 style="font-size:15.5px;font-weight:700;margin-bottom:4px">Yutuq va tasdiqlovchi hujjat yuklash</h3>
                    <p style="font-size:13.5px;color:var(--text-2);margin:0;line-height:1.55">Pedagog tegishli indikatorni tanlab, PDF yoki rasm shaklidagi rasmiy hujjatni yuklaydi.</p>
                  </div>
                </div>
                <div class="card pub-step-card pub-reveal glass-interactive">
                  <div class="pub-step-num">02</div>
                  <div>
                    <h3 style="font-size:15.5px;font-weight:700;margin-bottom:4px">Vakolatli ekspert tekshiruvi</h3>
                    <p style="font-size:13.5px;color:var(--text-2);margin:0;line-height:1.55">Faqat tegishli yo‘nalishga mas’ul ekspert yoki direktor hujjatni ko‘rib chiqib, asosli qaror qabul qiladi.</p>
                  </div>
                </div>
                <div class="card pub-step-card pub-reveal glass-interactive">
                  <div class="pub-step-num">03</div>
                  <div>
                    <h3 style="font-size:15.5px;font-weight:700;margin-bottom:4px">Avtomatik 130 ballik limit nazorati</h3>
                    <p style="font-size:13.5px;color:var(--text-2);margin:0;line-height:1.55">Har bir indikator va A/B/C bo‘limlar bo‘yicha ballar 26-AF buyruq chegaralariga muvofiq hisoblanadi.</p>
                  </div>
                </div>
                <div class="card pub-step-card pub-reveal glass-interactive">
                  <div class="pub-step-num">04</div>
                  <div>
                    <h3 style="font-size:15.5px;font-weight:700;margin-bottom:4px">Rasmiy reyting va A4 Portfolio</h3>
                    <p style="font-size:13.5px;color:var(--text-2);margin:0;line-height:1.55">Tasdiqlangan natijalar real vaqtda reyting jadvaliga chiqadi va chop etishga tayyor A4 portfolioga aylanadi.</p>
                  </div>
                </div>
              </div>
            </div>
          </section>

          <!-- Public Announcements -->
          <section id="pub-elonlar" class="pub-section pub-reveal">
            <div class="pub-section-head">
              <h2 class="pub-section-title">Ochiq e’lonlar va xabarlar</h2>
              <p class="pub-section-desc">Maktab ma’muriyati tomonidan e’lon qilingan rasmiy axborotlar.</p>
            </div>
            ${announcements.length === 0 ? `
              <div class="card" style="text-align:center;padding:36px 24px">
                <div style="color:var(--text-muted);font-size:13.5px">Hozircha ommaviy e’lonlar joylashtirilmagan. Ichki e’lonlarni ko‘rish uchun tizimga kiring.</div>
              </div>
            ` : `
              <div class="grid-2">
                ${announcements.map(a => `
                  <article class="card pub-ann-card glass-interactive">
                    <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:10px">
                      <span class="badge ${a.priority === 'urgent' ? 'badge-error' : (a.priority === 'important' ? 'badge-warning' : 'badge-neutral')}">
                        ${a.priority === 'urgent' ? 'Shoshilinch' : (a.priority === 'important' ? 'Muhim' : 'E’lon')}
                      </span>
                      <span style="font-size:12px;color:var(--text-muted)">${formatDateUz(a.publish_at)}</span>
                    </div>
                    <h3 style="font-size:16px;font-weight:700;margin-bottom:8px;color:var(--text)">${esc(a.title)}</h3>
                    <p style="font-size:13.5px;color:var(--text-2);line-height:1.6;margin:0;white-space:pre-line">${esc(a.body)}</p>
                  </article>
                `).join('')}
              </div>
            `}
          </section>

          ${hasContact ? `
            <section class="pub-section pub-reveal">
              <div class="card pub-contact-card glass-frosted">
                <div>
                  <h2 style="font-size:18px;font-weight:700;margin-bottom:6px">Maktab ma’muriyati va aloqa</h2>
                  ${cfg.leadership_note ? `<p style="font-size:13.5px;color:var(--text-2);margin:0">${esc(cfg.leadership_note)}</p>` : ''}
                </div>
                <div class="pub-contact-items">
                  ${cfg.address ? `<div class="pub-contact-item">${icon('map-pin', 15)}<span>${esc(cfg.address)}</span></div>` : ''}
                  ${cfg.phone ? `<div class="pub-contact-item">${icon('phone', 15)}<span>${esc(cfg.phone)}</span></div>` : ''}
                  ${cfg.email ? `<div class="pub-contact-item">${icon('mail', 15)}<span>${esc(cfg.email)}</span></div>` : ''}
                </div>
              </div>
            </section>
          ` : ''}
        </main>

        <footer class="pub-footer">
          <div class="pub-footer-inner">
            <div style="font-size:13px;color:var(--text-muted)">
              © ${new Date().getFullYear()} ${esc(schoolName)} · Maktab Nexus 26-AF
            </div>
            <div style="display:flex;align-items:center;gap:12px">
              <button type="button" class="btn btn-ghost btn-sm" id="pub-login-foot">Xodimlar kirishi</button>
            </div>
          </div>
        </footer>
      </div>
    `;

    $('#pub-theme-btn').onclick = () => {
      const next = resolveTheme() === 'dark' ? 'light' : 'dark';
      applyTheme(next);
      $('#pub-theme-btn').innerHTML = icon(next === 'dark' ? 'sun' : 'moon', 17);
    };

    const goLogin = () => onOpenLogin();
    $('#pub-login-top').onclick = goLogin;
    $('#pub-login-hero').onclick = goLogin;
    if ($('#pub-login-story')) $('#pub-login-story').onclick = goLogin;
    $('#pub-login-foot').onclick = goLogin;
    bindScrollAwareTopbar($('#pub-topbar'));
    bindPublicReveal(root);
    bindInteractiveGlass(root);
    animateCounters(root, false);
  };

  draw(null);
  const liveData = await api.fetchPublicHomepageData();
  if ($('#pub-hero-title')) draw(liveData);
}

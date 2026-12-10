// Norin IM — Cinematic Institutional Public Homepage
// Strictly public-safe: no private teacher rankings, scores, or private documents exposed.
import { IND, SEC, SITE_CONFIG, getTotalMaxPoints } from '../config.js';
import { api } from '../api.js';
import { icon } from '../icons.js';
import { $, $$, esc, applyTheme, resolveTheme, formatDateUz, animateCounters } from '../ui.js';
import { scriptSwitcherHtml } from '../script_i18n.js';
import { isDemoMode } from '../demo.js';
import {
  bindPublicReveal,
  bindPublicScrollEffects,
  bindInteractiveGlass,
  bindScrollAwareTopbar,
  syncLiquidPills,
  segmentedScoreRingSvg,
  animateEntranceWave
} from '../motion.js';

const FAQ_ITEMS = [
  {
    q: 'Baholash tizimi qanday hisoblanadi?',
    a: '26-AF-sonli buyruqqa muvofiq pedagog faoliyati uch bo‘limda baholanadi: A bo‘lim (Pedagoglar salohiyati), B bo‘lim (O‘quvchilar yutuqlari) va C bo‘lim (Fan bo‘yicha faollik). Barcha mezonlar shaffof qoidalar asosida avtomatik hisoblanadi.'
  },
  {
    q: 'Yuborilgan yutuqlarni kim tasdiqlaydi?',
    a: 'Har bir kiritilgan yutuq va yuklangan PDF/skan hujjat faqat tegishli yo‘nalishga biriktirilgan mas’ul ekspert yoki maktab direktori tomonidan ko‘rib chiqiladi. Tasdiqlanmagan yutuqlar rasmiy reyting balliga qo‘shilmaydi.'
  },
  {
    q: 'Baholash natijasidan norozi bo‘lganda nima qilish mumkin?',
    a: 'Pedagoglar shaxsiy kabinetdagi «Murojaatlar va apellyatsiyalar» bo‘limi orqali asoslantirilgan murojaat yuborishlari mumkin. Barcha qarorlar va izohlar audit tarixida saqlanadi.'
  },
  {
    q: 'Shaxsiy ma’lumotlar va hujjatlar xavfsizligi qanday ta’minlangan?',
    a: 'Ommaviy bosh sahifada hech qanday shaxsiy reyting ballari yoki hujjatlar ko‘rsatilmaydi. Barcha ichki ma’lumotlar rolga asoslangan kirish nazorati (RBAC) va vaqtinchalik himoyalangan havolalar orqali uzatiladi.'
  }
];

export async function renderPublicHome(root, { onOpenLogin }) {
  let activeSec = 'A';

  const renderExplorerCards = () => {
    const items = IND.filter(i => i.sec === activeSec);
    const tone = activeSec === 'A' ? 'primary' : (activeSec === 'B' ? 'success' : 'warning');
    return items.map(i => `
      <article class="card pub-ind-card glass-interactive stagger-item">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px">
          <span class="badge badge-${tone}">${i.sec}-${i.id}</span>
          <span style="font-size:12.5px;font-weight:700;color:var(--text);font-variant-numeric:tabular-nums">${(i.types || []).length} ta daraja</span>
        </div>
        <div style="font-size:14.5px;font-weight:650;color:var(--text);line-height:1.4">${esc(i.name)}</div>
        <div style="font-size:12px;color:var(--text-muted)">${(i.types || []).length} ta baholash darajasi · ${esc(i.doc)}</div>
      </article>
    `).join('');
  };

  const draw = data => {
    const isDark = resolveTheme() === 'dark';
    const sc = SITE_CONFIG;
    const secVis = sc.sections || {};
    const cfg = data?.config || {};
    const totalMax = getTotalMaxPoints();
    const stats = data?.stats || { indicators_count: IND.length, max_score: totalMax };
    const announcements = data?.announcements || [];
    const schoolName = sc.brand?.schoolName || cfg.school_name || 'Norin tuman ixtisoslashtirilgan maktabi';
    const shortSub = sc.brand?.subLabel || 'Norin IM · Rasmiy reyting tizimi';
    const badgeText = sc.brand?.badgeText || '26-AF Buyruq Standarti';
    const heroTitle = sc.hero?.title || schoolName;
    const tagline = sc.hero?.tagline || cfg.tagline || '26-AF buyruq asosidagi pedagoglar samaradorligi va reyting platformasi';
    const intro = sc.hero?.lead || cfg.intro || 'O‘qituvchilar salohiyati, o‘quvchilar yutuqlari va fan bo‘yicha faollikni shaffof, adolatli va hujjatlashtirilgan tarzda baholash ekotizimi.';
    const primaryCta = sc.hero?.primaryCta || 'Xodimlar kabinetiga kirish';
    const secondaryCta = sc.hero?.secondaryCta || `${IND.length} ta mezonni ko‘rish`;
    const noticeBanner = String(sc.hero?.noticeBanner || '').trim();
    const contact = {
      address: sc.contact?.address || cfg.address || '',
      phone: sc.contact?.phone || cfg.phone || '',
      email: sc.contact?.email || cfg.email || '',
      telegram: sc.contact?.telegram || '',
      leadership_note: sc.contact?.leadershipNote || cfg.leadership_note || ''
    };
    const faqList = (Array.isArray(sc.faq) && sc.faq.length) ? sc.faq : FAQ_ITEMS;
    const footerText = sc.brand?.footerText || `${schoolName} · Norin IM 26-AF`;
    const hasContact = Boolean(secVis.showContact !== false && (contact.address || contact.phone || contact.email || contact.telegram || contact.leadership_note));

    root.innerHTML = `
      <div class="pub-shell">
        <div class="pub-scroll-progress" aria-hidden="true"></div>
        ${noticeBanner ? `<div style="background:var(--primary);color:#fff;font-size:12.5px;font-weight:600;text-align:center;padding:8px 16px">${esc(noticeBanner)}</div>` : ''}

        <header class="pub-nav glass-nav glass-specular" id="pub-topbar">
          <div class="pub-nav-inner">
            <div class="brand-mark">
              <div class="brand-logo" style="background:#fff;padding:3px;border:1px solid var(--border)"><img src="assets/piima-logo.svg" alt="PIIMA" style="width:100%;height:100%;object-fit:contain;display:block"></div>
              <div class="brand-text">
                <div class="brand-name">${esc(schoolName)}</div>
                <div class="brand-sub">${esc(shortSub)}</div>
              </div>
            </div>

            <div class="pub-nav-actions">
              ${secVis.showPillars !== false ? '<a href="#pub-mezon" class="btn btn-ghost btn-sm hide-xs">26-AF Tizimi</a>' : ''}
              ${secVis.showExplorer !== false ? '<a href="#pub-explorer" class="btn btn-ghost btn-sm hide-xs">Mezonlar</a>' : ''}
              ${secVis.showProcess !== false ? '<a href="#pub-jarayon" class="btn btn-ghost btn-sm hide-xs">Jarayon</a>' : ''}
              ${secVis.showAnnouncements !== false ? '<a href="#pub-elonlar" class="btn btn-ghost btn-sm hide-xs">E’lonlar</a>' : ''}
              ${scriptSwitcherHtml()}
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
              <div class="pub-cinema-badge pub-text-mask">
                ${icon('sparkles', 14)}
                <span>${esc(badgeText)} · Shaffof reyting tizimi</span>
              </div>
              <h1 id="pub-hero-title" class="pub-hero-title pub-text-mask pub-text-mask-d1">${esc(heroTitle)}</h1>
              <p class="pub-hero-tagline pub-text-mask pub-text-mask-d2">${esc(tagline)}</p>
              <p class="pub-hero-lead pub-text-mask pub-text-mask-d3">${esc(intro)}</p>

              <div class="pub-hero-cta pub-text-mask pub-text-mask-d4">
                <button type="button" class="btn btn-primary" id="pub-login-hero" style="min-height:46px;padding:0 22px;border-radius:14px;font-size:14.5px">
                  ${icon('log-in', 17)} ${esc(primaryCta)}
                </button>
                <a href="#pub-explorer" class="btn btn-glass" style="min-height:46px;padding:0 18px;border-radius:14px">
                  ${esc(secondaryCta)} ${icon('chevron-down', 16)}
                </a>
              </div>
            </div>

            ${secVis.showHeroStats !== false ? `<div class="pub-hero-bento glass-frosted glass-specular glass-interactive" data-parallax="0.04">
              <div class="pub-bento-head">
                <span class="badge badge-primary">Rasmiy ko‘rsatkichlar</span>
                <span style="font-size:12px;color:var(--text-muted)">A · B · C · D1 bo‘limlar</span>
              </div>

              <div class="pub-ring-showcase">
                <div style="width:84px;height:84px;border-radius:50%;background:conic-gradient(var(--sec-a) 0deg 95deg, var(--sec-b) 95deg 190deg, var(--sec-c) 190deg 285deg, var(--primary) 285deg 360deg);padding:7px;display:flex;align-items:center;justify-content:center;flex-shrink:0;box-shadow:0 6px 20px rgba(37,99,235,0.18)">
                  <div style="width:100%;height:100%;border-radius:50%;background:var(--surface);display:flex;flex-direction:column;align-items:center;justify-content:center;line-height:1.15">
                    <span style="font-size:16px;font-weight:800;letter-spacing:-0.02em;color:var(--text)">26-AF</span>
                    <span style="font-size:10px;font-weight:600;color:var(--primary)">A·B·C·D1</span>
                  </div>
                </div>
                <div style="min-width:0">
                  <div style="font-size:13.5px;font-weight:700;color:var(--text)">26-AF reyting tuzilmasi</div>
                  <div style="font-size:12px;color:var(--text-muted);margin-top:3px;line-height:1.45">
                    <span style="color:var(--sec-a);font-weight:600">A: Salohiyat</span> ·
                    <span style="color:var(--sec-b);font-weight:600">B: O‘quvchilar</span> ·
                    <span style="color:var(--sec-c);font-weight:600">C: Faollik</span> ·
                    <span style="color:var(--primary);font-weight:600">D1: Intizom (±)</span>
                  </div>
                </div>
              </div>

              <div class="pub-stat-grid">
                <div class="pub-stat-tile glass-interactive">
                  <div class="pub-stat-val">4</div>
                  <div class="pub-stat-lbl">Baholash bo‘limi</div>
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
                    <div class="pub-stat-lbl">Tasdiqlangan natija</div>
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
            </div>` : ''}
          </section>

          <!-- 26-AF 3-Section Overview -->
          ${secVis.showPillars !== false ? `<section id="pub-mezon" class="pub-section pub-reveal">
            <div class="pub-section-head">
              <h2 class="pub-section-title">Baholashning uch asosiy ustuni</h2>
              <p class="pub-section-desc">Har bir pedagog faoliyati 26-AF-sonli buyruq asosida tasdiqlovchi hujjatlar bilan baholanadi.</p>
            </div>
            <div class="grid-3">
              <article class="card pub-pillar-card glass-interactive">
                <div class="pub-pillar-top">
                  <span class="badge badge-primary">A bo‘lim · 7 ta mezon</span>
                  <span class="pub-pillar-pts">Asosiy</span>
                </div>
                <h3 class="pub-pillar-title">${esc(SEC.A[0])}</h3>
                <p class="pub-pillar-desc">Ilmiy daraja, malaka toifasi, xalqaro va milliy fan sertifikatlari, malaka oshirish hamda metodik ishlar.</p>
              </article>

              <article class="card pub-pillar-card glass-interactive">
                <div class="pub-pillar-top">
                  <span class="badge badge-success">B bo‘lim · 4 ta mezon</span>
                  <span class="pub-pillar-pts">Natijalar</span>
                </div>
                <h3 class="pub-pillar-title">${esc(SEC.B[0])}</h3>
                <p class="pub-pillar-desc">Fan olimpiadalari g‘oliblari, o‘quvchilarning xalqaro/milliy sertifikatlari, STEAM/StartUp va sport natijalari.</p>
              </article>

              <article class="card pub-pillar-card glass-interactive">
                <div class="pub-pillar-top">
                  <span class="badge badge-warning">C bo‘lim · 4 ta mezon</span>
                  <span class="pub-pillar-pts">Faollik</span>
                </div>
                <h3 class="pub-pillar-title">${esc(SEC.C[0])}</h3>
                <p class="pub-pillar-desc">Sinf va choraklar bo‘yicha fan o‘zlashtirishi, tanlovlardagi ishtirok va sertifikat olgan o‘quvchilarni tayyorlash.</p>
              </article>
            </div>
          </section>` : ''}

          <!-- Interactive 15-Indicator 26-AF Explorer -->
          ${secVis.showExplorer !== false ? `<section id="pub-explorer" class="pub-section pub-reveal">
            <div class="pub-explorer-head">
              <div class="pub-section-head">
                <h2 class="pub-section-title">${IND.length} ta rasmiy indikator bo‘yicha mezonlar</h2>
                <p class="pub-section-desc">Bo‘limni tanlab, har bir mezonning baholash darajalarini ko‘ring.</p>
              </div>
              <div class="liquid-control-group" id="pub-sec-tabs" role="tablist" aria-label="26-AF bo‘limlari">
                <button type="button" class="seg-btn ${activeSec === 'A' ? 'active' : ''}" data-pub-sec="A">A · Salohiyat</button>
                <button type="button" class="seg-btn ${activeSec === 'B' ? 'active' : ''}" data-pub-sec="B">B · O‘quvchilar</button>
                <button type="button" class="seg-btn ${activeSec === 'C' ? 'active' : ''}" data-pub-sec="C">C · Faollik</button>
              </div>
            </div>
            <div class="pub-ind-grid" id="pub-ind-grid">
              ${renderExplorerCards()}
            </div>
          </section>` : ''}

          <!-- Sticky Institutional Storytelling -->
          ${secVis.showProcess !== false ? `<section id="pub-jarayon" class="pub-section pub-reveal">
            <div class="pub-story-grid">
              <div class="pub-sticky-panel glass-frosted glass-specular">
                <span class="badge badge-primary" style="margin-bottom:12px">Shaffof ish jarayoni</span>
                <h2 class="pub-section-title" style="margin-bottom:10px">Har bir ball hujjat bilan asoslanadi</h2>
                <p style="font-size:14px;color:var(--text-2);line-height:1.65;margin:0 0 18px">
                  Norin IM tizimida qo‘lda o‘zgartirish yoki noaniq baholashga yo‘l qo‘yilmaydi. Barcha mezonlar avtomatik chegara nazorati va mas’ul ekspert tasdig‘idan o‘tadi.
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
                    <h3 style="font-size:15.5px;font-weight:700;margin-bottom:4px">Avtomatik ball hisoblash tizimi</h3>
                    <p style="font-size:13.5px;color:var(--text-2);margin:0;line-height:1.55">Har bir indikator va A/B/C bo‘limlar bo‘yicha ballar 26-AF mezonlariga muvofiq avtomatik va shaffof hisoblanadi.</p>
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
          </section>` : ''}

          <!-- Interactive FAQ / Institutional Guarantees -->
          ${secVis.showFaq !== false ? `<section class="pub-section pub-reveal" aria-labelledby="pub-faq-title">
            <div class="pub-section-head">
              <h2 id="pub-faq-title" class="pub-section-title">Ko‘p beriladigan savollar va kafolatlar</h2>
              <p class="pub-section-desc">Baholash qoidalari, tekshiruv tartibi va ma’lumotlar xavfsizligi haqida asosiy ma’lumotlar.</p>
            </div>
            <div class="nexus-acc-list">
              ${faqList.map((item, idx) => `
                <div class="card nexus-acc-item ${idx === 0 ? 'is-open' : ''}">
                  <button type="button" class="nexus-acc-trigger" aria-expanded="${idx === 0 ? 'true' : 'false'}">
                    <span>${esc(item.q)}</span>
                    <span class="nexus-acc-chevron">${icon('chevron-down', 17)}</span>
                  </button>
                  <div class="nexus-acc-body">
                    <div class="nexus-acc-inner">
                      <div class="nexus-acc-content">${esc(item.a)}</div>
                    </div>
                  </div>
                </div>
              `).join('')}
            </div>
          </section>` : ''}

          <!-- Public Announcements -->
          ${secVis.showAnnouncements !== false ? `<section id="pub-elonlar" class="pub-section pub-reveal">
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
          </section>` : ''}

          ${hasContact ? `
            <section class="pub-section pub-reveal">
              <div class="card pub-contact-card glass-frosted">
                <div>
                  <h2 style="font-size:18px;font-weight:700;margin-bottom:6px">Maktab ma’muriyati va aloqa</h2>
                  ${contact.leadership_note ? `<p style="font-size:13.5px;color:var(--text-2);margin:0">${esc(contact.leadership_note)}</p>` : ''}
                </div>
                <div class="pub-contact-items">
                  ${contact.address ? `<div class="pub-contact-item">${icon('map-pin', 15)}<span>${esc(contact.address)}</span></div>` : ''}
                  ${contact.phone ? `<div class="pub-contact-item">${icon('phone', 15)}<span>${esc(contact.phone)}</span></div>` : ''}
                  ${contact.email ? `<div class="pub-contact-item">${icon('mail', 15)}<span>${esc(contact.email)}</span></div>` : ''}
                  ${contact.telegram ? `<div class="pub-contact-item">${icon('send', 15)}<span>${esc(contact.telegram)}</span></div>` : ''}
                </div>
              </div>
            </section>
          ` : ''}
        </main>

        <footer class="pub-footer">
          <div class="pub-footer-inner">
            <div style="font-size:13px;color:var(--text-muted)">
              © ${new Date().getFullYear()} ${esc(footerText)}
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

    $$('[data-pub-sec]').forEach(btn => {
      btn.onclick = () => {
        activeSec = btn.dataset.pubSec;
        $$('[data-pub-sec]').forEach(b => b.classList.toggle('active', b === btn));
        syncLiquidPills(root);
        const grid = $('#pub-ind-grid');
        if (grid) {
          grid.innerHTML = renderExplorerCards();
          animateEntranceWave(grid, '.pub-ind-card');
        }
      };
    });

    $$('.nexus-acc-trigger').forEach(btn => {
      btn.onclick = () => {
        const item = btn.closest('.nexus-acc-item');
        const willOpen = !item.classList.contains('is-open');
        item.classList.toggle('is-open', willOpen);
        btn.setAttribute('aria-expanded', willOpen ? 'true' : 'false');
      };
    });

    const goLogin = () => onOpenLogin();
    $('#pub-login-top').onclick = goLogin;
    $('#pub-login-hero').onclick = goLogin;
    if ($('#pub-login-story')) $('#pub-login-story').onclick = goLogin;
    $('#pub-login-foot').onclick = goLogin;

    bindScrollAwareTopbar($('#pub-topbar'));
    bindPublicScrollEffects(root);
    bindPublicReveal(root);
    bindInteractiveGlass(root);
    syncLiquidPills(root);
    animateCounters(root, false);
  };

  draw(null);
  const liveData = await api.fetchPublicHomepageData();
  if ($('#pub-hero-title')) draw(liveData);
}

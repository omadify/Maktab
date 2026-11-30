// MAKTAB NEXUS — Motion Engine (PRO MAX)
// View Transitions, Gliding Nav & Pill Indicators, Interactive Glass Sheen,
// Scroll-Linked Public Reveals, FLIP List Transitions, Keyboard-Aware Mobile Dock

let scrollCleanup = null;
let pointerCleanup = null;
let keyboardCleanup = null;

export function isReducedMotion() {
  return Boolean(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
}

/**
 * Smoothly wraps DOM route transitions with the View Transitions API when supported and motion is allowed.
 */
export function runViewTransition(updateFn) {
  if (!isReducedMotion() && typeof document.startViewTransition === 'function') {
    try {
      return document.startViewTransition(() => updateFn());
    } catch {}
  }
  updateFn();
  return null;
}

/**
 * Purposeful scroll-linked reveal for public homepage sections without scroll hijacking.
 */
export function bindPublicReveal(root = document) {
  const els = root.querySelectorAll('.pub-reveal');
  if (!els.length) return;
  if (isReducedMotion() || typeof IntersectionObserver !== 'function') {
    els.forEach(el => el.classList.add('is-visible'));
    return;
  }
  const io = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (entry.isIntersecting) {
        entry.target.classList.add('is-visible');
        io.unobserve(entry.target);
      }
    }
  }, { threshold: 0.1, rootMargin: '0px 0px -24px 0px' });
  els.forEach(el => io.observe(el));
}

/**
 * Slides a `.liquid-pill-indicator` smoothly behind the active button inside `.liquid-control-group` or `.tabs-pill`.
 */
export function syncLiquidPills(root = document) {
  root.querySelectorAll('.tabs-pill, .liquid-control-group').forEach(group => {
    const active = group.querySelector('.tab-btn.active, .seg-btn.active');
    let pill = group.querySelector(':scope > .liquid-pill-indicator');
    if (!active) {
      if (pill) pill.style.opacity = '0';
      return;
    }
    if (!pill) {
      pill = document.createElement('span');
      pill.className = 'liquid-pill-indicator';
      pill.setAttribute('aria-hidden', 'true');
      group.insertBefore(pill, group.firstChild);
    }
    const updatePos = () => {
      const gRect = group.getBoundingClientRect();
      const aRect = active.getBoundingClientRect();
      if (!aRect.width) return;
      const left = aRect.left - gRect.left - 4;
      const top = aRect.top - gRect.top - 4;
      pill.style.opacity = '1';
      pill.style.width = `${aRect.width}px`;
      pill.style.height = `${aRect.height}px`;
      pill.style.transform = `translate3d(${left}px, ${top}px, 0)`;
    };
    requestAnimationFrame(updatePos);
  });
}

/**
 * Glides the floating `.sidebar-nav-pill` to the active `.nav-item.active` inside `.sidebar-nav`.
 */
export function syncSidebarActivePill(sidebarNav) {
  if (!sidebarNav) return;
  const active = sidebarNav.querySelector('.nav-item.active');
  let pill = sidebarNav.querySelector(':scope > .sidebar-nav-pill');
  if (!active) {
    if (pill) pill.style.opacity = '0';
    return;
  }
  if (!pill) {
    pill = document.createElement('span');
    pill.className = 'sidebar-nav-pill';
    pill.setAttribute('aria-hidden', 'true');
    sidebarNav.insertBefore(pill, sidebarNav.firstChild);
  }
  const update = () => {
    const navRect = sidebarNav.getBoundingClientRect();
    const actRect = active.getBoundingClientRect();
    if (!actRect.height) return;
    const top = actRect.top - navRect.top + sidebarNav.scrollTop;
    const left = actRect.left - navRect.left;
    pill.style.opacity = '1';
    pill.style.width = `${actRect.width}px`;
    pill.style.height = `${actRect.height}px`;
    pill.style.transform = `translate3d(${left}px, ${top}px, 0)`;
  };
  requestAnimationFrame(update);
}

/**
 * Attaches scroll-aware glass elevation to the floating topbar without continuous layout thrashing.
 */
export function bindScrollAwareTopbar(topbarEl) {
  if (scrollCleanup) {
    scrollCleanup();
    scrollCleanup = null;
  }
  if (!topbarEl) return;
  let ticking = false;
  const onScroll = () => {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(() => {
      topbarEl.classList.toggle('is-scrolled', window.scrollY > 12);
      ticking = false;
    });
  };
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();
  scrollCleanup = () => window.removeEventListener('scroll', onScroll);
}

/**
 * Binds pointer-reactive specular sheen (--mx, --my) to `.glass-interactive` and `.bento-card` surfaces.
 */
export function bindInteractiveGlass(root = document) {
  if (pointerCleanup) {
    pointerCleanup();
    pointerCleanup = null;
  }
  if (isReducedMotion()) return;
  let rafId = 0;
  let lastTarget = null;
  let lastX = 0;
  let lastY = 0;

  const onMove = e => {
    const card = e.target && e.target.closest ? e.target.closest('.glass-interactive, .bento-card') : null;
    if (!card) return;
    lastTarget = card;
    lastX = e.clientX;
    lastY = e.clientY;
    if (rafId) return;
    rafId = requestAnimationFrame(() => {
      rafId = 0;
      if (!lastTarget) return;
      const rect = lastTarget.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const px = Math.round(((lastX - rect.left) / rect.width) * 100);
      const py = Math.round(((lastY - rect.top) / rect.height) * 100);
      lastTarget.style.setProperty('--mx', `${px}%`);
      lastTarget.style.setProperty('--my', `${py}%`);
    });
  };

  root.addEventListener('pointermove', onMove, { passive: true });
  pointerCleanup = () => {
    root.removeEventListener('pointermove', onMove);
    if (rafId) cancelAnimationFrame(rafId);
  };
}

/**
 * Hides the mobile floating dock when the virtual keyboard opens so form controls are never obscured.
 */
export function bindMobileKeyboardDock(dockEl) {
  if (keyboardCleanup) {
    keyboardCleanup();
    keyboardCleanup = null;
  }
  if (!dockEl || !window.visualViewport) return;
  const vv = window.visualViewport;
  const check = () => {
    const keyboardOpen = vv.height < window.innerHeight * 0.78;
    dockEl.classList.toggle('is-keyboard-open', keyboardOpen);
  };
  vv.addEventListener('resize', check, { passive: true });
  check();
  keyboardCleanup = () => vv.removeEventListener('resize', check);
}

/**
 * Lightweight FLIP animation for reordered/filtered cards or rows.
 */
export function animateFlipElements(container, selector = '[data-flip-key]') {
  if (isReducedMotion() || !container) return () => {};
  const before = new Map();
  container.querySelectorAll(selector).forEach(el => {
    before.set(el.dataset.flipKey, el.getBoundingClientRect());
  });
  return () => {
    requestAnimationFrame(() => {
      container.querySelectorAll(selector).forEach(el => {
        const prev = before.get(el.dataset.flipKey);
        if (!prev) return;
        const next = el.getBoundingClientRect();
        const dx = prev.left - next.left;
        const dy = prev.top - next.top;
        if (Math.abs(dx) < 1 && Math.abs(dy) < 1) return;
        el.animate(
          [
            { transform: `translate3d(${dx}px, ${dy}px, 0)` },
            { transform: 'translate3d(0, 0, 0)' }
          ],
          { duration: 260, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' }
        );
      });
    });
  };
}

/**
 * Renders a crisp SVG radial score ring (e.g. 130-point ring or section ring) with smooth arc animation.
 */
export function scoreRingSvg({ value = 0, max = 130, size = 124, stroke = 10, color = 'var(--primary)', label = '', sub = '' }) {
  const r = (size - stroke) / 2;
  const circ = 2 * Math.PI * r;
  const ratio = Math.max(0, Math.min(1, max > 0 ? value / max : 0));
  const offset = circ * (1 - ratio);
  const cx = size / 2;
  return `
    <div class="score-ring-wrap" style="width:${size}px;height:${size}px">
      <svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" role="img" aria-label="${label || `${value} / ${max}`}">
        <circle cx="${cx}" cy="${cx}" r="${r}" fill="none" stroke="var(--bg-subtle)" stroke-width="${stroke}"/>
        <circle cx="${cx}" cy="${cx}" r="${r}" fill="none" stroke="${color}" stroke-width="${stroke}"
          stroke-linecap="round"
          stroke-dasharray="${circ.toFixed(2)}"
          stroke-dashoffset="${offset.toFixed(2)}"
          transform="rotate(-90 ${cx} ${cx})"
          class="progress-ring-arc"
          style="--ring-circ:${circ.toFixed(2)};--ring-offset:${offset.toFixed(2)}"/>
      </svg>
      <div class="score-ring-center">
        <span class="score-ring-val">${value}</span>
        ${sub ? `<span class="score-ring-sub">${sub}</span>` : ''}
      </div>
    </div>
  `;
}

/**
 * Signature 3-segment concentric/segmented 130-point ring (A=50, B=30, C=50) for Teacher Workspace.
 */
export function segmentedScoreRingSvg({ a = 0, b = 0, c = 0, total = 0, max = 130, size = 152, stroke = 12 }) {
  const r = (size - stroke) / 2;
  const circ = 2 * Math.PI * r;
  const cx = size / 2;
  const gap = 4;
  const aLen = Math.max(0, (a / max) * circ - (a > 0 ? gap : 0));
  const bLen = Math.max(0, (b / max) * circ - (b > 0 ? gap : 0));
  const cLen = Math.max(0, (c / max) * circ - (c > 0 ? gap : 0));
  const aOff = 0;
  const bOff = -((a / max) * circ);
  const cOff = -(((a + b) / max) * circ);

  return `
    <div class="score-ring-wrap" style="width:${size}px;height:${size}px">
      <svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" role="img" aria-label="Jami ball ${total} / ${max}">
        <circle cx="${cx}" cy="${cx}" r="${r}" fill="none" stroke="var(--bg-subtle)" stroke-width="${stroke}"/>
        ${a > 0 ? `<circle cx="${cx}" cy="${cx}" r="${r}" fill="none" stroke="var(--sec-a)" stroke-width="${stroke}" stroke-linecap="round" stroke-dasharray="${aLen.toFixed(2)} ${circ.toFixed(2)}" stroke-dashoffset="${aOff.toFixed(2)}" transform="rotate(-90 ${cx} ${cx})"/>` : ''}
        ${b > 0 ? `<circle cx="${cx}" cy="${cx}" r="${r}" fill="none" stroke="var(--sec-b)" stroke-width="${stroke}" stroke-linecap="round" stroke-dasharray="${bLen.toFixed(2)} ${circ.toFixed(2)}" stroke-dashoffset="${bOff.toFixed(2)}" transform="rotate(-90 ${cx} ${cx})"/>` : ''}
        ${c > 0 ? `<circle cx="${cx}" cy="${cx}" r="${r}" fill="none" stroke="var(--sec-c)" stroke-width="${stroke}" stroke-linecap="round" stroke-dasharray="${cLen.toFixed(2)} ${circ.toFixed(2)}" stroke-dashoffset="${cOff.toFixed(2)}" transform="rotate(-90 ${cx} ${cx})"/>` : ''}
      </svg>
      <div class="score-ring-center">
        <span class="score-ring-val" data-count="${total}" style="font-size:30px">${total}</span>
        <span class="score-ring-sub">/ ${max} ball</span>
      </div>
    </div>
  `;
}

let parallaxCleanup = null;

/**
 * Scroll-driven subtle parallax & top scroll progress hairline for the public homepage.
 * Pure GPU transform (translate3d / scaleX) inside requestAnimationFrame.
 */
export function bindPublicScrollEffects(root = document) {
  if (parallaxCleanup) {
    parallaxCleanup();
    parallaxCleanup = null;
  }
  const progressBar = root.querySelector('.pub-scroll-progress');
  const parallaxEls = Array.from(root.querySelectorAll('[data-parallax]'));
  if (!progressBar && !parallaxEls.length) return;

  if (isReducedMotion()) {
    if (progressBar) progressBar.style.transform = 'scaleX(0)';
    return;
  }

  let ticking = false;
  const update = () => {
    ticking = false;
    const sy = window.scrollY || 0;
    const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    if (progressBar) {
      const ratio = Math.max(0, Math.min(1, sy / maxScroll));
      progressBar.style.transform = `scaleX(${ratio.toFixed(4)})`;
    }
    for (const el of parallaxEls) {
      const speed = Number(el.dataset.parallax || 0.08);
      const offset = Math.max(-42, Math.min(42, sy * speed));
      el.style.transform = `translate3d(0, ${offset.toFixed(1)}px, 0)`;
    }
  };

  const onScroll = () => {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(update);
  };
  window.addEventListener('scroll', onScroll, { passive: true });
  update();
  parallaxCleanup = () => window.removeEventListener('scroll', onScroll);
}

/**
 * Coordinates Web Animations API entrance waves for newly rendered grids or lists.
 */
export function animateEntranceWave(container, selector = '.stagger-item, .bento-card, .podium-card') {
  if (isReducedMotion() || !container) return;
  const items = container.querySelectorAll(selector);
  items.forEach((el, idx) => {
    if (el.dataset.waveAnimated) return;
    el.dataset.waveAnimated = '1';
    if (typeof el.animate === 'function') {
      el.animate(
        [
          { opacity: 0, transform: 'translate3d(0, 12px, 0) scale(0.99)' },
          { opacity: 1, transform: 'translate3d(0, 0, 0) scale(1)' }
        ],
        {
          duration: 300,
          delay: Math.min(idx * 38, 260),
          easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
          fill: 'backwards'
        }
      );
    }
  });
}

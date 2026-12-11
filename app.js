// Application Orchestrator V10: Aether Institutional, Public Homepage, E'lonlar, Liquid Shell & RBAC Router
import { ROLE, IMAP, DISCIPLINE_RULES, SITE_CONFIG, applyScoringConfig, applySiteConfig, getRoleLabel } from './js/config.js';
import { api, saveSession, loadSession, isV4SecurityActive } from './js/api.js';
import { isDemoMode } from './js/demo.js';
import { icon } from './js/icons.js';
import { initScriptEngine, scriptSwitcherHtml } from './js/script_i18n.js';
import {
  $,
  $$,
  esc,
  toast,
  confirmDialog,
  applyTheme,
  resolveTheme,
  initThemeListener,
  avatarHtml,
  skeletonDashboardHtml,
  animateCounters
} from './js/ui.js';
import {
  syncLiquidPills,
  syncSidebarActivePill,
  bindScrollAwareTopbar,
  bindInteractiveGlass,
  bindMobileKeyboardDock,
  animateEntranceWave,
  runViewTransition
} from './js/motion.js';
import { renderPublicHome } from './js/views/public_home.js';
import { renderOwnerStudio, resetOwnerStudioState } from './js/views/owner_studio.js';
import { renderLogin, renderPasswordChange } from './js/views/auth.js';
import { buildNotifications, markLocalNotifRead, openGlobalSearch } from './js/command.js';
import { renderDashboard, renderMyResults, renderAnalytics, resetDashboardViewState } from './js/views/dashboard.js';
import { renderRanking, resetRankingViewState } from './js/views/ranking.js';
import { renderTeachersDirectory, renderProfile, renderPortfolioPrint, resetProfileViewState } from './js/views/profile.js';
import { renderAddEntry, renderReviews, renderCriteria, resetEntriesViewState } from './js/views/entries.js';
import { renderAdmin, renderReports, renderSettings, resetAdminViewState } from './js/views/admin.js';
import { renderMonitoring } from './js/views/monitoring.js';
import { renderMyActivity } from './js/views/activity.js';
import { renderAppeals, resetAppealsViewState } from './js/views/appeals.js';
import { renderDevPlan, resetDevPlanViewState } from './js/views/dev_plan.js';
import { renderAnnouncements, resetAnnouncementsViewState } from './js/views/announcements.js';
import { renderDiscipline } from './js/views/discipline.js';

const STATE = {
  users: [],
  entries: [],
  disciplineScores: [],
  monitoring: { available: false, activities: [], logins: [], presence: [] },
  myActivity: { available: null, rows: [] },
  appeals: { available: null, rows: [] },
  devGoals: { available: null, rows: [] },
  announcements: { available: null, rows: [] },
  serverNotifications: [],
  loading: false,
  syncError: null,
  lastSync: null
};

let ME = null;
let PUBLIC_VIEW = 'home';
let SESSION_EXPIRES_AT = null;
let CUR_ROUTE = 'dashboard';
let ROUTE_PARAMS = {};
let SIDEBAR_COLLAPSED = localStorage.getItem('reyting_sidebar_collapsed') === '1';
let MOBILE_DRAWER_OPEN = false;
let IS_OFFLINE = !navigator.onLine;
let LAST_CREDS = [];
let DIRTY_FORM = false;
let LAST_RENDERED_ROUTE = null;
let IS_BACKGROUND_REFRESH = false;
let HEARTBEAT_TIMER = null;
let AUTO_SYNC_TIMER = null;
let AUTO_SYNC_BUSY = false;
let LAST_SYNC_FP = '';
let EXPIRY_WARNED = false;

const ROUTE_TITLES = {
  owner_studio: 'Owner Studio',
  dashboard: 'Boshqaruv paneli',
  my_results: 'Mening natijam',
  add_entry: 'Natija qo‘shish',
  ranking: 'Reyting jadvali',
  teachers: 'Pedagoglar',
  profile: 'Pedagog profili',
  portfolio_print: 'A4 Portfolio',
  reviews: 'Tasdiqlash markazi',
  d1: 'D1 — Ijro intizomi',
  criteria: 'Baholash mezonlari',
  analytics: 'Statistika',
  reports: 'Hisobotlar',
  admin: 'Foydalanuvchilar',
  monitoring: 'So‘nggi harakatlar',
  login_history: 'Kirishlar tarixi',
  presence: 'Faol foydalanuvchilar',
  my_activity: 'Mening faoliyatim',
  appeals: 'Murojaatlar va apellyatsiyalar',
  announcements: 'E’lonlar',
  dev_plan: 'Rivojlanish rejasi',
  settings: 'Sozlamalar'
};

function getNavSections() {
  if (!ME) return [];
  const role = ME.role;
  const pendingReviewCount = STATE.entries.filter(e => {
    if (e.status !== 'pending') return false;
    if (role === 'director' || role === 'owner') return true;
    if (role === 'reviewer') return Boolean(IMAP[e.ind]?.resp.includes(ME.name));
    return false;
  }).length;

  const openAppealsCount = (STATE.appeals.rows || []).filter(a => ['new', 'in_review', 'needs_info'].includes(a.status)).length;
  const sections = [];

  if (role === 'director' || role === 'owner') {
    if (role === 'owner') {
      sections.push({
        title: 'Owner Studio',
        items: [
          { id: 'owner_studio', label: 'Saytni boshqarish', icon: 'sparkles' }
        ]
      });
    }
    sections.push({
      title: 'Asosiy',
      items: [
        { id: 'dashboard', label: 'Boshqaruv paneli', icon: 'layout-dashboard' },
        { id: 'ranking', label: 'Reyting jadvali', icon: 'trophy' },
        { id: 'teachers', label: 'Pedagoglar', icon: 'users' }
      ]
    });
    sections.push({
      title: 'Baholash va murojaatlar',
      items: [
        { id: 'reviews', label: 'Tasdiqlash markazi', icon: 'check-circle', badge: pendingReviewCount },
        { id: 'd1', label: 'D1 (Ijro intizomi)', icon: 'shield' },
        { id: 'appeals', label: 'Murojaatlar', icon: 'message-square', badge: openAppealsCount },
        { id: 'announcements', label: 'E’lonlar', icon: 'megaphone' },
        { id: 'criteria', label: 'Baholash mezonlari', icon: 'book-open' }
      ]
    });
    sections.push({
      title: 'Tahlil va boshqaruv',
      items: [
        { id: 'analytics', label: 'Statistika', icon: 'bar-chart-3' },
        { id: 'reports', label: 'Hisobotlar', icon: 'file-text' },
        { id: 'admin', label: 'Foydalanuvchilar', icon: 'shield' },
        { id: 'monitoring', label: 'Monitoring', icon: 'activity' }
      ]
    });
  } else if (role === 'it_admin') {
    sections.push({
      title: 'Texnik boshqaruv',
      items: [
        { id: 'dashboard', label: 'Boshqaruv paneli', icon: 'layout-dashboard' },
        { id: 'admin', label: 'Foydalanuvchilar', icon: 'users' },
        { id: 'monitoring', label: 'Monitoring', icon: 'activity' },
        { id: 'ranking', label: 'Reyting jadvali', icon: 'trophy' },
        { id: 'teachers', label: 'Pedagoglar', icon: 'user-check' }
      ]
    });
    sections.push({
      title: 'Ma’lumotnoma va hisobot',
      items: [
        { id: 'appeals', label: 'Murojaatlar', icon: 'message-square', badge: openAppealsCount },
        { id: 'announcements', label: 'E’lonlar', icon: 'megaphone' },
        { id: 'reports', label: 'Hisobotlar', icon: 'file-text' },
        { id: 'criteria', label: 'Baholash mezonlari', icon: 'book-open' }
      ]
    });
  } else if (role === 'reviewer') {
    sections.push({
      title: 'Baholash markazi',
      items: [
        { id: 'dashboard', label: 'Boshqaruv paneli', icon: 'layout-dashboard' },
        { id: 'reviews', label: 'Tasdiqlash navbati', icon: 'check-circle', badge: pendingReviewCount },
        { id: 'd1', label: 'D1 (Ijro intizomi)', icon: 'shield' },
        { id: 'appeals', label: 'Murojaatlar', icon: 'message-square', badge: openAppealsCount },
        { id: 'ranking', label: 'Reyting jadvali', icon: 'trophy' }
      ]
    });
    sections.push({
      title: 'Katalog va tahlil',
      items: [
        { id: 'teachers', label: 'Pedagoglar', icon: 'users' },
        { id: 'announcements', label: 'E’lonlar', icon: 'megaphone' },
        { id: 'criteria', label: 'Baholash mezonlari', icon: 'book-open' },
        { id: 'analytics', label: 'Statistika', icon: 'bar-chart-3' },
        { id: 'reports', label: 'Hisobotlar', icon: 'file-text' },
        { id: 'my_activity', label: 'Mening faoliyatim', icon: 'clock' }
      ]
    });
  } else {
    sections.push({
      title: 'Asosiy',
      items: [
        { id: 'dashboard', label: 'Boshqaruv paneli', icon: 'layout-dashboard' },
        { id: 'my_results', label: 'Mening natijam', icon: 'award' },
        { id: 'ranking', label: 'Reyting jadvali', icon: 'trophy' },
        { id: 'add_entry', label: 'Natija qo‘shish', icon: 'plus' }
      ]
    });
    sections.push({
      title: 'Shaxsiy kabinet',
      items: [
        { id: 'profile', label: 'Profil va portfolio', icon: 'user' },
        { id: 'announcements', label: 'E’lonlar', icon: 'megaphone' },
        { id: 'appeals', label: 'Murojaatlar', icon: 'message-square', badge: openAppealsCount },
        { id: 'dev_plan', label: 'Rivojlanish rejasi', icon: 'target' },
        { id: 'd1', label: 'D1 (Ijro intizomi)', icon: 'shield' },
        { id: 'criteria', label: 'Baholash mezonlari', icon: 'book-open' }
      ]
    });
  }

  sections.push({
    title: 'Tizim',
    items: [{ id: 'settings', label: 'Sozlamalar', icon: 'settings' }]
  });

  if (role === 'owner') return sections;
  const mods = SITE_CONFIG.modules || {};
  return sections
    .map(sec => ({
      ...sec,
      items: sec.items.filter(it => mods[it.id] !== false)
    }))
    .filter(sec => sec.items.length > 0);
}

function getMobileDockItems() {
  if (!ME) return [];
  if (ME.role === 'owner') {
    return [
      { id: 'owner_studio', label: 'Studio', icon: 'sparkles' },
      { id: 'dashboard', label: 'Panel', icon: 'layout-dashboard' },
      { id: 'criteria', label: 'Ballar', icon: 'book-open' },
      { id: 'admin', label: 'Xodimlar', icon: 'users' }
    ];
  }
  const mods = SITE_CONFIG.modules || {};
  let items;
  if (ME.role === 'director') {
    items = [
      { id: 'dashboard', label: 'Panel', icon: 'layout-dashboard' },
      { id: 'reviews', label: 'Tasdiq', icon: 'check-circle' },
      { id: 'ranking', label: 'Reyting', icon: 'trophy' },
      { id: 'appeals', label: 'Murojaat', icon: 'message-square' }
    ];
  } else if (ME.role === 'it_admin') {
    items = [
      { id: 'dashboard', label: 'Panel', icon: 'layout-dashboard' },
      { id: 'admin', label: 'Xodimlar', icon: 'users' },
      { id: 'ranking', label: 'Reyting', icon: 'trophy' },
      { id: 'monitoring', label: 'Monitor', icon: 'activity' }
    ];
  } else if (ME.role === 'reviewer') {
    items = [
      { id: 'dashboard', label: 'Panel', icon: 'layout-dashboard' },
      { id: 'reviews', label: 'Navbat', icon: 'check-circle' },
      { id: 'ranking', label: 'Reyting', icon: 'trophy' },
      { id: 'appeals', label: 'Murojaat', icon: 'message-square' }
    ];
  } else {
    items = [
      { id: 'dashboard', label: 'Panel', icon: 'layout-dashboard' },
      { id: 'my_results', label: 'Natija', icon: 'award' },
      { id: 'add_entry', label: 'Qo‘shish', icon: 'plus' },
      { id: 'profile', label: 'Profil', icon: 'user' }
    ];
  }
  return items.filter(it => mods[it.id] !== false);
}

function getAllowedRoutes(role) {
  let routes;
  if (role === 'owner') {
    return ['owner_studio', 'dashboard', 'reviews', 'd1', 'ranking', 'teachers', 'criteria', 'analytics', 'reports', 'admin', 'monitoring', 'login_history', 'presence', 'my_activity', 'appeals', 'announcements', 'dev_plan', 'profile', 'portfolio_print', 'settings'];
  }
  if (role === 'director') {
    routes = ['dashboard', 'reviews', 'd1', 'ranking', 'teachers', 'criteria', 'analytics', 'reports', 'admin', 'monitoring', 'login_history', 'presence', 'my_activity', 'appeals', 'announcements', 'dev_plan', 'profile', 'portfolio_print', 'settings'];
  } else if (role === 'it_admin') {
    routes = ['dashboard', 'admin', 'teachers', 'ranking', 'criteria', 'reports', 'monitoring', 'login_history', 'presence', 'my_activity', 'appeals', 'announcements', 'profile', 'portfolio_print', 'settings'];
  } else if (role === 'reviewer') {
    routes = ['dashboard', 'reviews', 'd1', 'ranking', 'teachers', 'criteria', 'analytics', 'reports', 'my_activity', 'appeals', 'announcements', 'profile', 'portfolio_print', 'settings'];
  } else {
    routes = ['dashboard', 'my_results', 'add_entry', 'd1', 'ranking', 'criteria', 'my_activity', 'appeals', 'announcements', 'dev_plan', 'profile', 'portfolio_print', 'settings'];
  }
  const mods = SITE_CONFIG.modules || {};
  return routes.filter(r => mods[r] !== false);
}

function computeStateFingerprint() {
  const eSum = (STATE.entries || []).map(e => `${e.id}:${e.status}:${e.pts}:${e.note || ''}`).join('|');
  const uSum = (STATE.users || []).map(u => `${u.id}:${u.active}:${u.role}:${u.name}`).join('|');
  const nSum = (STATE.serverNotifications || []).map(n => `${n.id}:${n.is_read}`).join('|');
  const aSum = (STATE.appeals?.rows || []).map(a => `${a.id}:${a.status}:${a.updated_at || ''}`).join('|');
  const anSum = (STATE.announcements?.rows || []).map(a => `${a.id}:${a.updated_at || ''}`).join('|');
  const dSum = (STATE.disciplineScores || []).map(d => `${d.id}:${d.pts}`).join('|');
  const gSum = (STATE.devGoals?.rows || []).map(g => `${g.id}:${g.status}:${g.updated_at || ''}`).join('|');
  const mSum = String((STATE.monitoring?.activities || []).length);
  const sSum = JSON.stringify({
    ind: Object.keys(IMAP).map(k => [k, IMAP[k].types]),
    disc: DISCIPLINE_RULES.map(d => [d.id, d.name, d.max, d.active])
  });
  const meSum = ME ? `${ME.id}:${ME.role}:${ME.name}:${ME.must_change}` : '';
  return `${eSum}#${uSum}#${nSum}#${aSum}#${anSum}#${dSum}#${gSum}#${mSum}#${sSum}#${meSum}#${JSON.stringify(SITE_CONFIG || {})}`;
}

function isUserEditingOrModalOpen() {
  if (CUR_ROUTE === 'owner_studio' || CUR_ROUTE === 'add_entry') return true;
  if (document.querySelector('.modal-backdrop, .drawer-right-backdrop, .app-shell.mobile-drawer-open, .sheet-backdrop, .modal-card')) return true;
  const ae = document.activeElement;
  if (ae && ['INPUT', 'TEXTAREA', 'SELECT'].includes(ae.tagName)) return true;
  return false;
}

async function runBackgroundAutoSync(minAgeMs = 15000) {
  if (!ME || IS_OFFLINE || AUTO_SYNC_BUSY || STATE.loading) return;
  if (document.visibilityState !== 'visible') return;
  if (STATE.lastSync && (Date.now() - STATE.lastSync.getTime()) < minAgeMs) return;
  if (isUserEditingOrModalOpen()) return;
  AUTO_SYNC_BUSY = true;
  const prevFp = LAST_SYNC_FP || computeStateFingerprint();
  try {
    await syncData(false);
    const nextFp = computeStateFingerprint();
    LAST_SYNC_FP = nextFp;
    if (nextFp !== prevFp && !isUserEditingOrModalOpen()) {
      IS_BACKGROUND_REFRESH = true;
      render();
    }
  } finally {
    AUTO_SYNC_BUSY = false;
  }
}

function startHeartbeat() {
  stopHeartbeat();
  if (!ME) return;
  AUTO_SYNC_TIMER = setInterval(() => { runBackgroundAutoSync(18000); }, 20000);
  const beat = () => {
    if (!ME || document.visibilityState !== 'visible') return;
    const now = Date.now();
    if (SESSION_EXPIRES_AT) {
      const remMs = new Date(SESSION_EXPIRES_AT).getTime() - now;
      if (remMs <= 0) {
        toast('Sessiya muddati tugadi. Qayta kiring.', 'warning');
        handleLogout();
        return;
      }
      if (!EXPIRY_WARNED && remMs <= 10 * 60 * 1000) {
        EXPIRY_WARNED = true;
        toast('Sessiya muddati 10 daqiqadan kam qoldi. Muhim o‘zgarishlarni saqlang.', 'warning', 7000);
      }
    }
    if (ME.role === 'owner' || !isV4SecurityActive()) return;
    const lastBeat = Number(localStorage.getItem('reyting_last_beat') || 0);
    if (now - lastBeat < 40000) return;
    localStorage.setItem('reyting_last_beat', String(now));
    api.heartbeatPresence();
  };
  HEARTBEAT_TIMER = setInterval(beat, 50000);
}

function stopHeartbeat() {
  if (HEARTBEAT_TIMER) {
    clearInterval(HEARTBEAT_TIMER);
    HEARTBEAT_TIMER = null;
  }
  if (AUTO_SYNC_TIMER) {
    clearInterval(AUTO_SYNC_TIMER);
    AUTO_SYNC_TIMER = null;
  }
}

function resetAllModules() {
  resetDashboardViewState();
  resetRankingViewState();
  resetProfileViewState();
  resetEntriesViewState();
  resetAdminViewState();
  resetAppealsViewState();
  resetDevPlanViewState();
  resetAnnouncementsViewState();
  resetOwnerStudioState();
}

async function handleLogout() {
  stopHeartbeat();
  DIRTY_FORM = false;
  await api.logout();
  ME = null;
  SESSION_EXPIRES_AT = null;
  CUR_ROUTE = 'dashboard';
  ROUTE_PARAMS = {};
  LAST_CREDS = [];
  LAST_RENDERED_ROUTE = null;
  STATE.users = [];
  STATE.entries = [];
  STATE.disciplineScores = [];
  STATE.monitoring = { available: false, activities: [], logins: [], presence: [] };
  STATE.myActivity = { available: null, rows: [] };
  STATE.appeals = { available: null, rows: [] };
  STATE.devGoals = { available: null, rows: [] };
  STATE.announcements = { available: null, rows: [] };
  STATE.serverNotifications = [];
  LAST_SYNC_FP = '';
  resetAllModules();
  render();
}

async function syncData(showToastOnError = false) {
  if (!ME) return;
  STATE.loading = true;
  STATE.syncError = null;
  try {
    const [ws, scoringCfg, siteCfg] = await Promise.all([
      api.fetchWorkspaceData(),
      api.fetchScoringConfig().catch(() => null),
      api.fetchSiteConfig().catch(() => null)
    ]);
    if (scoringCfg) applyScoringConfig(scoringCfg);
    if (siteCfg) applySiteConfig(siteCfg);
    STATE.users = ws.users || [];
    STATE.entries = ws.entries || [];
    STATE.disciplineScores = ws.disciplineScores || [];
    STATE.lastSync = new Date();

    const serverMe = ws.me || STATE.users.find(x => x.id === ME.id);
    if (serverMe) {
      if (!serverMe.active) {
        toast('Hisobingiz faolsizlashtirilgan.', 'warning');
        await handleLogout();
        return;
      }
      ME = serverMe;
      saveSession(ME);
    }

    const tasks = [];
    if (['director', 'owner', 'it_admin'].includes(ME.role) && isV4SecurityActive()) {
      tasks.push(api.fetchMonitoringData(150).then(m => { STATE.monitoring = m; }).catch(() => {}));
    }
    if (isV4SecurityActive()) {
      tasks.push(api.fetchNotifications().then(n => { STATE.serverNotifications = n; }).catch(() => {}));
      tasks.push(api.fetchMyActivity(120).then(a => { STATE.myActivity = a; }).catch(() => {}));
      tasks.push(api.fetchAnnouncements().then(an => { STATE.announcements = an; }).catch(() => {}));
      if (['teacher', 'reviewer', 'director', 'owner', 'it_admin'].includes(ME.role)) {
        tasks.push(api.fetchAppeals().then(ap => { STATE.appeals = ap; }).catch(() => {}));
      }
      if (getAllowedRoutes(ME.role).includes('dev_plan')) {
        tasks.push(api.fetchDevGoals().then(dg => { STATE.devGoals = dg; }).catch(() => {}));
      }
    }
    if (tasks.length) await Promise.all(tasks);
    LAST_SYNC_FP = computeStateFingerprint();
    startHeartbeat();
  } catch (err) {
    const msg = err.message || 'Ma’lumotlarni yuklashda xatolik yuz berdi.';
    if (/Sessiya muddati tugagan|yaroqsiz/i.test(msg)) {
      toast('Sessiya muddati tugadi. Qayta tizimga kiring.', 'warning');
      await handleLogout();
      return;
    }
    STATE.syncError = msg;
    if (showToastOnError) toast(STATE.syncError, 'error');
  } finally {
    STATE.loading = false;
  }
}

function getContext() {
  const navPages = getNavSections().flatMap(s => s.items);
  const tryLeave = async nextFn => {
    if (DIRTY_FORM && CUR_ROUTE === 'add_entry') {
      const ok = await confirmDialog({
        title: 'Saqlanmagan ma’lumotlar',
        message: 'Kiritilgan ma’lumotlar hali yuborilmadi. Sahifadan chiqishni xohlaysizmi?',
        confirmText: 'Chiqish',
        cancelText: 'Qolish'
      });
      if (!ok) return;
      DIRTY_FORM = false;
    }
    nextFn();
  };

  return {
    me: ME,
    users: STATE.users,
    entries: STATE.entries,
    disciplineScores: STATE.disciplineScores,
    monitoring: STATE.monitoring,
    myActivity: STATE.myActivity,
    appeals: STATE.appeals,
    devGoals: STATE.devGoals,
    announcements: STATE.announcements,
    serverNotifications: STATE.serverNotifications,
    lastSync: STATE.lastSync,
    route: CUR_ROUTE,
    params: ROUTE_PARAMS,
    navPages,
    lastCreds: LAST_CREDS,
    setLastCreds: creds => { LAST_CREDS = creds; },
    setDirtyForm: flag => { DIRTY_FORM = Boolean(flag); },
    toggleTheme: () => {
      const next = resolveTheme() === 'dark' ? 'light' : 'dark';
      applyTheme(next);
      IS_BACKGROUND_REFRESH = true;
      render();
    },
    navigate: (route, params = {}) => {
      if (route === CUR_ROUTE && JSON.stringify(params) === JSON.stringify(ROUTE_PARAMS)) return;
      tryLeave(() => {
        const allowed = getAllowedRoutes(ME?.role);
        CUR_ROUTE = allowed.includes(route) ? route : 'dashboard';
        ROUTE_PARAMS = params;
        MOBILE_DRAWER_OPEN = false;
        IS_BACKGROUND_REFRESH = false;
        const hashTarget = params?.uid ? `#${CUR_ROUTE}/${params.uid}` : `#${CUR_ROUTE}`;
        if (window.location.hash !== hashTarget) history.pushState(null, '', hashTarget);
        runViewTransition(() => render());
        window.scrollTo(0, 0);
      });
    },
    openProfile: uid => {
      tryLeave(() => {
        CUR_ROUTE = 'profile';
        ROUTE_PARAMS = { uid };
        MOBILE_DRAWER_OPEN = false;
        IS_BACKGROUND_REFRESH = false;
        const hashTarget = `#profile/${uid}`;
        if (window.location.hash !== hashTarget) history.pushState(null, '', hashTarget);
        runViewTransition(() => render());
        window.scrollTo(0, 0);
      });
    },
    openPortfolioPrint: uid => {
      tryLeave(() => {
        CUR_ROUTE = 'portfolio_print';
        ROUTE_PARAMS = { uid };
        MOBILE_DRAWER_OPEN = false;
        IS_BACKGROUND_REFRESH = false;
        const hashTarget = `#portfolio_print/${uid}`;
        if (window.location.hash !== hashTarget) history.pushState(null, '', hashTarget);
        runViewTransition(() => render());
        window.scrollTo(0, 0);
      });
    },
    refresh: async () => {
      IS_BACKGROUND_REFRESH = true;
      await syncData(true);
      render();
    },
    openPasswordModal: () => {
      renderPasswordChange($('#root'), {
        user: ME,
        forced: false,
        onDone: () => { saveSession(ME); render(); },
        onCancel: () => render()
      });
    },
    logout: () => handleLogout()
  };
}

function renderBreadcrumb() {
  const parts = [{ label: 'Platforma', route: 'dashboard' }];
  if (CUR_ROUTE === 'profile') {
    const tid = ROUTE_PARAMS.uid || ME.id;
    const targetUser = STATE.users.find(u => u.id === tid) || (tid === ME.id ? ME : null);
    parts.push(['director', 'owner', 'reviewer', 'it_admin'].includes(ME.role) ? { label: 'Pedagoglar', route: 'teachers' } : { label: 'Reyting jadvali', route: 'ranking' });
    parts.push({ label: targetUser ? targetUser.name : 'Profil' });
  } else if (CUR_ROUTE === 'portfolio_print') {
    const targetUser = STATE.users.find(u => u.id === (ROUTE_PARAMS.uid || ME.id));
    parts.push({ label: 'Reyting jadvali', route: 'ranking' });
    parts.push({ label: `${targetUser ? targetUser.name : 'Pedagog'} · A4 Portfolio` });
  } else {
    parts.push({ label: ROUTE_TITLES[CUR_ROUTE] || 'Boshqaruv paneli' });
  }

  return `
    <nav class="breadcrumbs" aria-label="Sahifa yo‘li">
      ${parts.map((p, idx) => `
        ${idx > 0 ? `<span class="breadcrumbs-sep">${icon('chevron-right', 13)}</span>` : ''}
        ${idx === parts.length - 1 || !p.route
          ? `<span class="breadcrumbs-current">${esc(p.label)}</span>`
          : `<span class="breadcrumbs-root" data-bc-route="${p.route}">${esc(p.label)}</span>`}
      `).join('')}
    </nav>
  `;
}

function renderAppShell() {
  const root = $('#root');
  const ctx = getContext();
  const allowed = getAllowedRoutes(ME.role);
  if (!allowed.includes(CUR_ROUTE)) CUR_ROUTE = 'dashboard';

  const navSections = getNavSections();
  const dockItems = getMobileDockItems();
  const notifications = buildNotifications({
    ...ctx,
    appeals: STATE.appeals.rows || [],
    devGoals: STATE.devGoals.rows || [],
    announcements: STATE.announcements.rows || []
  });
  const unreadCount = notifications.filter(n => !n.read).length;
  const isDark = resolveTheme() === 'dark';

  const quickAction = ME.role === 'teacher'
    ? `<button type="button" class="btn btn-primary btn-sm btn-pill" id="topbar-quick-btn">${icon('plus', 15)} <span class="hide-xs">Natija qo‘shish</span></button>`
    : (['director', 'owner', 'reviewer'].includes(ME.role)
      ? `<button type="button" class="btn btn-primary btn-sm btn-pill" id="topbar-quick-btn">${icon('check-circle', 15)} <span class="hide-xs">Tasdiqlash</span></button>`
      : `<button type="button" class="btn btn-primary btn-sm btn-pill" id="topbar-quick-btn">${icon('user-plus', 15)} <span class="hide-xs">Pedagog qo‘shish</span></button>`);

  // Build real-state Nexus Control Capsule summary
  const pendingForRole = STATE.entries.filter(e => {
    if (e.status !== 'pending') return false;
    if (ME.role === 'director' || ME.role === 'owner') return true;
    if (ME.role === 'reviewer') return Boolean(IMAP[e.ind]?.resp.includes(ME.name));
    if (ME.role === 'teacher') return e.uid === ME.id;
    return false;
  }).length;
  const openAppealsForRole = (STATE.appeals.rows || []).filter(a => ['new', 'in_review', 'needs_info'].includes(a.status)).length;
  const capsuleDotClass = IS_OFFLINE ? 'is-warn' : (STATE.loading ? 'is-sync' : (pendingForRole > 0 ? 'is-active' : 'is-ok'));
  const capsuleLabel = IS_OFFLINE
    ? 'Oflayn rejim'
    : STATE.loading
      ? 'Sinxronlanmoqda…'
      : (['director', 'owner', 'reviewer'].includes(ME.role)
        ? (pendingForRole > 0 ? `${pendingForRole} ta navbatda` : 'Navbat bo‘sh')
        : (ME.role === 'teacher'
          ? (pendingForRole > 0 ? `${pendingForRole} ta tekshiruvda` : 'Tizim barqaror')
          : `${STATE.users.filter(u => u.active).length} faol xodim`));

  const skipPageAnim = LAST_RENDERED_ROUTE === CUR_ROUTE || IS_BACKGROUND_REFRESH;

  root.innerHTML = `
    <div class="app-shell ${SIDEBAR_COLLAPSED ? 'sidebar-collapsed' : ''} ${MOBILE_DRAWER_OPEN ? 'mobile-drawer-open' : ''}">
      <div class="drawer-backdrop" id="drawer-backdrop"></div>

      <aside class="sidebar glass-nav glass-specular noprint" aria-label="Asosiy navigatsiya">
        <div class="sidebar-head">
          <div class="brand-mark">
            <div class="brand-logo" style="background:#fff;padding:3px;border:1px solid var(--border)"><img src="assets/piima-logo.svg" alt="PIIMA" style="width:100%;height:100%;object-fit:contain;display:block"></div>
            <div class="brand-text">
              <div class="brand-name">${esc(SITE_CONFIG.brand?.shortName || 'Norin IM')}</div>
              <div class="brand-sub">${esc(SITE_CONFIG.brand?.subLabel || 'Norin tuman maktabi')}</div>
            </div>
          </div>
          <button type="button" class="btn btn-ghost btn-icon btn-sm sidebar-collapse-btn" id="sidebar-toggle-btn"
            title="${SIDEBAR_COLLAPSED ? 'Menyuni yoyish' : 'Menyuni yig‘ish'}"
            aria-label="${SIDEBAR_COLLAPSED ? 'Menyuni yoyish' : 'Menyuni yig‘ish'}">
            ${icon(SIDEBAR_COLLAPSED ? 'panel-left-open' : 'panel-left-close', 16)}
          </button>
        </div>

        <div class="sidebar-nav" id="sidebar-nav-scroll">
          ${navSections.map(sec => `
            <div class="nav-section">
              <div class="nav-section-title">${esc(sec.title)}</div>
              ${sec.items.map(item => {
                const isActive = CUR_ROUTE === item.id || (item.id === 'profile' && CUR_ROUTE === 'profile' && (ROUTE_PARAMS.uid || ME.id) === ME.id);
                return `
                  <button type="button" class="nav-item ${isActive ? 'active' : ''}" data-route="${item.id}" data-tooltip="${esc(item.label)}" aria-current="${isActive ? 'page' : 'false'}">
                    ${icon(item.icon, 17)}
                    <span class="nav-item-label">${esc(item.label)}</span>
                    ${item.badge > 0 ? `<span class="nav-badge">${item.badge}</span>` : ''}
                  </button>
                `;
              }).join('')}
            </div>
          `).join('')}
        </div>

        <div class="sidebar-foot">
          <div class="sidebar-user-card glass-interactive" style="cursor:pointer" id="sidebar-user-btn" title="Profilni ochish">
            ${avatarHtml(ME.name, 'sm', ME.avatar_url)}
            <div class="sidebar-user-meta">
              <div class="sidebar-user-name">${esc(ME.name)}</div>
              <div class="sidebar-user-role">${esc(getRoleLabel(ME.role))}</div>
            </div>
          </div>
        </div>
      </aside>

      <div class="workspace">
        <header class="topbar glass-nav glass-specular noprint" id="app-topbar">
          <div class="topbar-left">
            <button type="button" class="btn btn-ghost btn-icon mobile-menu-btn" id="mobile-menu-btn" aria-label="Menyuni ochish">${icon('menu', 19)}</button>
            ${renderBreadcrumb()}
          </div>

          <div class="popover-wrap hide-xs">
            <button type="button" class="nexus-capsule glass-clear" id="nexus-capsule-btn" aria-expanded="false" aria-label="Tizim holati">
              <span class="nexus-capsule-dot ${capsuleDotClass}"></span>
              <span class="nexus-capsule-label">${esc(capsuleLabel)}</span>
              ${openAppealsForRole > 0 ? `<span class="nexus-capsule-chip">${openAppealsForRole} murojaat</span>` : ''}
            </button>
            <div class="popover-menu glass-dense nexus-capsule-panel" id="nexus-capsule-menu" style="display:none">
              <div class="nexus-capsule-head">
                <div>
                  <div style="font-size:12.5px;font-weight:700;color:var(--text)">Tizim holati</div>
                  <div style="font-size:11.5px;color:var(--text-muted)">${STATE.lastSync ? `Oxirgi sinxronizatsiya: ${STATE.lastSync.toLocaleTimeString('uz-UZ', { hour: '2-digit', minute: '2-digit' })}` : 'Mahalliy ma’lumotlar'}</div>
                </div>
                <button type="button" class="btn btn-ghost btn-icon btn-sm" id="capsule-refresh-btn" title="Yangilash" aria-label="Yangilash">${icon('refresh-cw', 14)}</button>
              </div>
              <div class="dropdown-sep"></div>
              <div style="display:flex;flex-direction:column;gap:4px">
                ${['director', 'owner', 'reviewer'].includes(ME.role) ? `
                  <button type="button" class="dropdown-item" id="cap-reviews">${icon('check-circle', 15)} Tasdiqlash navbati (${pendingForRole})</button>
                ` : ''}
                ${ME.role === 'teacher' ? `
                  <button type="button" class="dropdown-item" id="cap-add-entry">${icon('plus', 15)} Yangi natija kiritish</button>
                  <button type="button" class="dropdown-item" id="cap-my-results">${icon('award', 15)} Mening natijalarim</button>
                ` : ''}
                ${ME.role === 'it_admin' ? `
                  <button type="button" class="dropdown-item" id="cap-admin">${icon('users', 15)} Foydalanuvchilar boshqaruvi</button>
                  <button type="button" class="dropdown-item" id="cap-monitoring">${icon('activity', 15)} Tizim monitoringi</button>
                ` : ''}
                <button type="button" class="dropdown-item" id="cap-search">${icon('search', 15)} Tezkor qidiruv (Ctrl+K)</button>
                <button type="button" class="dropdown-item" id="cap-theme">${icon(isDark ? 'sun' : 'moon', 15)} ${isDark ? 'Yorug‘ mavzuga o‘tish' : 'Tungi mavzuga o‘tish'}</button>
              </div>
            </div>
          </div>

          <div class="topbar-right">
            <button type="button" class="search-trigger" id="global-search-btn" aria-label="Tezkor qidiruv">
              ${icon('search', 14)}
              <span class="search-trigger-text">Qidiruv…</span>
              <span class="kbd-hint">Ctrl+K</span>
            </button>

            ${quickAction}

            <div class="popover-wrap">
              <button type="button" class="btn btn-ghost btn-icon" id="notif-btn" aria-label="Bildirishnomalar" title="Bildirishnomalar" style="position:relative">
                ${icon('bell', 17)}
                ${unreadCount > 0 ? '<span class="notif-dot"></span>' : ''}
              </button>
              <div class="popover-menu popover-lg" id="notif-menu" style="display:none">
                <div style="display:flex;align-items:center;justify-content:space-between;padding:8px 10px 6px">
                  <span style="font-size:13px;font-weight:600">Bildirishnomalar (${unreadCount})</span>
                  ${unreadCount > 0 ? `<button type="button" class="btn btn-ghost btn-sm" id="mark-all-read-btn" style="padding:2px 8px;min-height:26px;font-size:11.5px">${icon('check-check', 13)} O‘qildi</button>` : ''}
                </div>
                <div class="dropdown-sep"></div>
                <div style="max-height:320px;overflow-y:auto;display:flex;flex-direction:column;gap:3px">
                  ${notifications.length === 0
                    ? `<div style="padding:24px 12px;text-align:center;font-size:12.5px;color:var(--text-muted)">Hozircha yangi bildirishnomalar yo‘q</div>`
                    : notifications.map((n, idx) => `
                      <button type="button" class="dropdown-item" data-notif-idx="${idx}" style="align-items:flex-start;padding:9px 10px;${n.read ? 'opacity:0.65' : 'background:var(--primary-soft)'}">
                        <span style="color:var(--${n.tone === 'neutral' ? 'text-muted' : n.tone});margin-top:2px">${icon(n.icon, 15)}</span>
                        <div style="min-width:0;flex:1">
                          <div style="font-size:12.5px;font-weight:${n.read ? '500' : '600'};color:var(--text);white-space:normal">${esc(n.title)}</div>
                          <div style="font-size:11.5px;color:var(--text-muted);white-space:normal;margin-top:2px">${esc(n.desc)}</div>
                        </div>
                      </button>
                    `).join('')}
                </div>
              </div>
            </div>

            ${scriptSwitcherHtml()}

            <button type="button" class="btn btn-ghost btn-icon" id="theme-toggle-btn" title="Mavzu" aria-label="Mavzuni almashtirish">
              ${icon(isDark ? 'sun' : 'moon', 17)}
            </button>

            <div class="popover-wrap">
              <button type="button" class="btn btn-ghost btn-pill" id="profile-menu-btn" style="padding:4px 10px 4px 4px;gap:7px" aria-label="Profil menyusi">
                ${avatarHtml(ME.name, 'sm', ME.avatar_url)}
                <span class="hide-xs" style="font-size:13px;font-weight:500;max-width:120px;overflow:hidden;text-overflow:ellipsis">${esc(ME.name.split(' ')[0])}</span>
                <span class="hide-xs" style="display:inline-flex">${icon('chevron-down', 14)}</span>
              </button>
              <div class="popover-menu" id="profile-menu" style="display:none">
                <div style="padding:8px 10px">
                  <div style="font-size:13px;font-weight:600;color:var(--text)">${esc(ME.name)}</div>
                  <div style="font-size:12px;color:var(--text-muted)">${esc(getRoleLabel(ME.role))}</div>
                  ${ME.subject ? `<div style="font-size:11.5px;color:var(--primary);margin-top:2px">${esc(ME.subject)}</div>` : ''}
                </div>
                <div class="dropdown-sep"></div>
                <button type="button" class="dropdown-item" id="pm-profile">${icon('user', 15)} Mening profilim</button>
                <button type="button" class="dropdown-item" id="pm-activity">${icon('clock', 15)} Mening faoliyatim</button>
                <button type="button" class="dropdown-item" id="pm-settings">${icon('settings', 15)} Sozlamalar</button>
                <button type="button" class="dropdown-item" id="pm-password">${icon('key', 15)} Parolni almashtirish</button>
                <div class="dropdown-sep"></div>
                <button type="button" class="dropdown-item danger" id="pm-logout">${icon('log-out', 15)} Tizimdan chiqish</button>
              </div>
            </div>
          </div>
        </header>

        ${IS_OFFLINE && !isDemoMode() ? `
          <div class="offline-banner" role="status">
            ${icon('wifi-off', 15)}<span>Internet aloqasi uzilgan. Ma’lumotlar yangilanmayapti.</span>
          </div>
        ` : ''}
        ${isDemoMode() ? `
          <div class="pub-demo-banner noprint" role="status" style="width:100%;margin:0 0 12px">
            ${icon('info', 15)}<span><b>Sinov (Demo) rejimi:</b> Xavfsiz mahalliy ko‘rish — haqiqiy bazaga yozilmaydi.</span>
          </div>
        ` : ''}

        <main class="main-content ${skipPageAnim ? 'no-anim' : 'page-enter'}" id="main-view"></main>
      </div>

      <!-- Native Mobile Bottom Dock -->
      <nav class="mobile-bottom-nav glass-nav glass-specular noprint" id="mobile-bottom-nav" aria-label="Tezkor mobil navigatsiya">
        ${dockItems.map(item => {
          const isAct = CUR_ROUTE === item.id || (item.id === 'profile' && CUR_ROUTE === 'profile' && (ROUTE_PARAMS.uid || ME.id) === ME.id);
          return `
            <button type="button" class="mbn-item ${isAct ? 'active' : ''}" data-route="${item.id}" aria-current="${isAct ? 'page' : 'false'}">
              ${icon(item.icon, 19)}
              <span class="mbn-label">${esc(item.label)}</span>
            </button>
          `;
        }).join('')}
        <button type="button" class="mbn-item" id="mbn-more-btn" aria-label="Barcha bo‘limlar">
          ${icon('menu', 19)}
          <span class="mbn-label">Menyu</span>
        </button>
      </nav>
    </div>
  `;

  LAST_RENDERED_ROUTE = CUR_ROUTE;
  bindScrollAwareTopbar($('#app-topbar'));

  $$('[data-route]').forEach(btn => {
    btn.onclick = () => {
      const r = btn.dataset.route;
      ctx.navigate(r, r === 'profile' ? { uid: ME.id } : {});
    };
  });
  $$('[data-bc-route]').forEach(el => { el.onclick = () => ctx.navigate(el.dataset.bcRoute); });

  const toggleBtn = $('#sidebar-toggle-btn');
  if (toggleBtn) {
    toggleBtn.onclick = () => {
      SIDEBAR_COLLAPSED = !SIDEBAR_COLLAPSED;
      localStorage.setItem('reyting_sidebar_collapsed', SIDEBAR_COLLAPSED ? '1' : '0');
      IS_BACKGROUND_REFRESH = true;
      render();
    };
  }

  const openDrawer = () => {
    MOBILE_DRAWER_OPEN = !MOBILE_DRAWER_OPEN;
    $('.app-shell').classList.toggle('mobile-drawer-open', MOBILE_DRAWER_OPEN);
  };
  $('#mobile-menu-btn').onclick = openDrawer;
  const mbnMore = $('#mbn-more-btn');
  if (mbnMore) mbnMore.onclick = openDrawer;
  $('#drawer-backdrop').onclick = () => {
    MOBILE_DRAWER_OPEN = false;
    $('.app-shell').classList.remove('mobile-drawer-open');
  };

  $('#sidebar-user-btn').onclick = () => ctx.openProfile(ME.id);
  $('#global-search-btn').onclick = () => openGlobalSearch(ctx);
  $('#topbar-quick-btn').onclick = () => {
    if (ME.role === 'teacher') ctx.navigate('add_entry');
    else if (['director', 'owner', 'reviewer'].includes(ME.role)) ctx.navigate('reviews');
    else ctx.navigate('admin');
  };
  $('#theme-toggle-btn').onclick = () => ctx.toggleTheme();

  const notifMenu = $('#notif-menu');
  const profileMenu = $('#profile-menu');
  const capsuleMenu = $('#nexus-capsule-menu');
  const capsuleBtn = $('#nexus-capsule-btn');
  const closePopovers = () => {
    const nm = $('#notif-menu');
    const pm = $('#profile-menu');
    const cm = $('#nexus-capsule-menu');
    const cb = $('#nexus-capsule-btn');
    if (nm) nm.style.display = 'none';
    if (pm) pm.style.display = 'none';
    if (cm) cm.style.display = 'none';
    if (cb) cb.setAttribute('aria-expanded', 'false');
  };
  window._closeTopbarPopovers = closePopovers;

  if (capsuleBtn && capsuleMenu) {
    capsuleBtn.onclick = e => {
      e.stopPropagation();
      const open = capsuleMenu.style.display === 'block';
      closePopovers();
      capsuleMenu.style.display = open ? 'none' : 'block';
      capsuleBtn.setAttribute('aria-expanded', open ? 'false' : 'true');
    };
    capsuleMenu.onclick = e => e.stopPropagation();
    const capRefresh = $('#capsule-refresh-btn');
    if (capRefresh) capRefresh.onclick = () => { closePopovers(); ctx.refresh(); };
    const capRev = $('#cap-reviews');
    if (capRev) capRev.onclick = () => { closePopovers(); ctx.navigate('reviews'); };
    const capAdd = $('#cap-add-entry');
    if (capAdd) capAdd.onclick = () => { closePopovers(); ctx.navigate('add_entry'); };
    const capMy = $('#cap-my-results');
    if (capMy) capMy.onclick = () => { closePopovers(); ctx.navigate('my_results'); };
    const capAdm = $('#cap-admin');
    if (capAdm) capAdm.onclick = () => { closePopovers(); ctx.navigate('admin'); };
    const capMon = $('#cap-monitoring');
    if (capMon) capMon.onclick = () => { closePopovers(); ctx.navigate('monitoring'); };
    const capSearch = $('#cap-search');
    if (capSearch) capSearch.onclick = () => { closePopovers(); openGlobalSearch(ctx); };
    const capTheme = $('#cap-theme');
    if (capTheme) capTheme.onclick = () => { closePopovers(); ctx.toggleTheme(); };
  }

  $('#notif-btn').onclick = e => {
    e.stopPropagation();
    const open = notifMenu.style.display === 'block';
    closePopovers();
    notifMenu.style.display = open ? 'none' : 'block';
  };
  $('#profile-menu-btn').onclick = e => {
    e.stopPropagation();
    const open = profileMenu.style.display === 'block';
    closePopovers();
    profileMenu.style.display = open ? 'none' : 'block';
  };
  notifMenu.onclick = e => e.stopPropagation();
  profileMenu.onclick = e => e.stopPropagation();

  const markAllBtn = $('#mark-all-read-btn');
  if (markAllBtn) {
    markAllBtn.onclick = async () => {
      markLocalNotifRead(notifications.map(n => n.id));
      STATE.serverNotifications.forEach(sn => { sn.is_read = true; });
      await api.markNotificationRead(null);
      IS_BACKGROUND_REFRESH = true;
      render();
    };
  }

  $$('[data-notif-idx]').forEach(btn => {
    btn.onclick = () => { closePopovers(); notifications[Number(btn.dataset.notifIdx)].action(); };
  });
  $('#pm-profile').onclick = () => { closePopovers(); ctx.openProfile(ME.id); };
  $('#pm-activity').onclick = () => { closePopovers(); ctx.navigate('my_activity'); };
  $('#pm-settings').onclick = () => { closePopovers(); ctx.navigate('settings'); };
  $('#pm-password').onclick = () => { closePopovers(); ctx.openPasswordModal(); };
  $('#pm-logout').onclick = () => { closePopovers(); ctx.logout(); };

  const main = $('#main-view');
  if (STATE.loading && !STATE.users.length) {
    main.innerHTML = skeletonDashboardHtml();
    return;
  }

  if (STATE.syncError && !STATE.users.length) {
    main.innerHTML = `
      <div class="card">
        <div class="empty-state">
          <div class="empty-icon" style="color:var(--error);border-color:var(--error-border)">${icon('alert-circle', 22)}</div>
          <h3 class="empty-title">Ma’lumotlarni yuklab bo‘lmadi</h3>
          <p class="empty-desc">${esc(STATE.syncError)}</p>
          <button type="button" class="btn btn-primary" id="retry-sync-btn">${icon('refresh-cw', 15)} Qayta urinish</button>
        </div>
      </div>
    `;
    $('#retry-sync-btn').onclick = () => ctx.refresh();
    return;
  }

  if (CUR_ROUTE === 'owner_studio') renderOwnerStudio(main, ctx);
  else if (CUR_ROUTE === 'dashboard') renderDashboard(main, ctx);
  else if (CUR_ROUTE === 'my_results') renderMyResults(main, ctx);
  else if (CUR_ROUTE === 'add_entry') renderAddEntry(main, ctx);
  else if (CUR_ROUTE === 'ranking') renderRanking(main, ctx);
  else if (CUR_ROUTE === 'teachers') renderTeachersDirectory(main, ctx);
  else if (CUR_ROUTE === 'profile') renderProfile(main, ctx);
  else if (CUR_ROUTE === 'portfolio_print') renderPortfolioPrint(main, ctx);
  else if (CUR_ROUTE === 'reviews') renderReviews(main, ctx);
  else if (CUR_ROUTE === 'd1') renderDiscipline(main, ctx);
  else if (CUR_ROUTE === 'criteria') renderCriteria(main, ctx);
  else if (CUR_ROUTE === 'analytics') renderAnalytics(main, ctx);
  else if (CUR_ROUTE === 'reports') renderReports(main, ctx);
  else if (CUR_ROUTE === 'admin') renderAdmin(main, ctx);
  else if (CUR_ROUTE === 'monitoring' || CUR_ROUTE === 'login_history' || CUR_ROUTE === 'presence') renderMonitoring(main, ctx);
  else if (CUR_ROUTE === 'my_activity') renderMyActivity(main, ctx);
  else if (CUR_ROUTE === 'appeals') renderAppeals(main, ctx);
  else if (CUR_ROUTE === 'announcements') renderAnnouncements(main, ctx);
  else if (CUR_ROUTE === 'dev_plan') renderDevPlan(main, ctx);
  else if (CUR_ROUTE === 'settings') renderSettings(main, ctx);

  syncLiquidPills(main);
  syncSidebarActivePill($('#sidebar-nav-scroll'));
  bindInteractiveGlass(root);
  bindMobileKeyboardDock($('#mobile-bottom-nav'));
  if (!skipPageAnim) animateEntranceWave(main);
  animateCounters(main, skipPageAnim);
  IS_BACKGROUND_REFRESH = false;
}

function render() {
  const root = $('#root');
  if (!ME) {
    stopHeartbeat();
    if (PUBLIC_VIEW === 'home') {
      renderPublicHome(root, {
        onOpenLogin: () => {
          PUBLIC_VIEW = 'login';
          render();
          window.scrollTo(0, 0);
        }
      });
      return;
    }
    renderLogin(root, {
      onBackHome: () => {
        PUBLIC_VIEW = 'home';
        render();
        window.scrollTo(0, 0);
      },
      onLoginSuccess: async user => {
        const sess = loadSession();
        ME = user;
        PUBLIC_VIEW = 'home';
        SESSION_EXPIRES_AT = sess?.expiresAt || null;
        EXPIRY_WARNED = false;
        CUR_ROUTE = 'dashboard';
        IS_BACKGROUND_REFRESH = false;
        await syncData(true);
        render();
      }
    });
    return;
  }

  if (ME.must_change) {
    renderPasswordChange(root, {
      user: ME,
      forced: true,
      onDone: () => { saveSession(ME); render(); }
    });
    return;
  }

  if (ME && ME.role !== 'owner' && SITE_CONFIG.modules?.maintenanceMode) {
    root.innerHTML = `
      <div style="min-height:100vh;display:flex;align-items:center;justify-content:center;padding:24px;background:var(--bg)">
        <div class="card" style="max-width:440px;text-align:center;padding:36px 28px">
          <div style="width:52px;height:52px;border-radius:16px;background:var(--primary-soft);color:var(--primary);display:flex;align-items:center;justify-content:center;margin:0 auto 14px">${icon('settings', 24)}</div>
          <h2 style="font-size:20px;font-weight:700;margin-bottom:8px">Texnik yangilanish</h2>
          <p style="font-size:14px;color:var(--text-2);line-height:1.6;margin-bottom:18px">${esc(SITE_CONFIG.modules.maintenanceMessage || 'Platforma tez orada qayta ishga tushadi.')}</p>
          <button type="button" class="btn btn-secondary" id="maint-logout-btn">Chiqish</button>
        </div>
      </div>
    `;
    $('#maint-logout-btn').onclick = () => handleLogout();
    return;
  }

  renderAppShell();
}

document.addEventListener('click', () => { if (window._closeTopbarPopovers) window._closeTopbarPopovers(); });
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && window._closeTopbarPopovers) window._closeTopbarPopovers();
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
    if (!ME || ME.must_change) return;
    e.preventDefault();
    openGlobalSearch(getContext());
  }
});

window.addEventListener('beforeunload', e => {
  if (DIRTY_FORM && CUR_ROUTE === 'add_entry') {
    e.preventDefault();
    e.returnValue = '';
  }
});

window.addEventListener('online', () => { IS_OFFLINE = false; toast('Internet aloqasi tiklandi.', 'success'); if (ME) { runBackgroundAutoSync(0); render(); } });
window.addEventListener('offline', () => { IS_OFFLINE = true; toast('Internet aloqasi uzildi.', 'warning'); if (ME) render(); });
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && ME) {
    runBackgroundAutoSync(8000);
  }
});
window.addEventListener('focus', () => {
  if (ME) runBackgroundAutoSync(10000);
});
window.addEventListener('storage', e => {
  if (e.key !== 'maktab_session_v4' || isDemoMode()) return;
  if (!e.newValue) {
    if (ME) {
      stopHeartbeat();
      try { sessionStorage.removeItem('maktab_session_v4'); sessionStorage.removeItem('maktab_user'); } catch {}
      ME = null;
      SESSION_EXPIRES_AT = null;
      LAST_CREDS = [];
      LAST_SYNC_FP = '';
      PUBLIC_VIEW = 'home';
      resetAllModules();
      render();
    }
    return;
  }
  try {
    const parsed = JSON.parse(e.newValue);
    if (!parsed?.user || !parsed?.token) return;
    if (parsed.expiresAt && new Date(parsed.expiresAt).getTime() <= Date.now()) return;
    if (!ME || ME.id !== parsed.user.id) {
      ME = parsed.user;
      SESSION_EXPIRES_AT = parsed.expiresAt || null;
      CUR_ROUTE = 'dashboard';
      LAST_CREDS = [];
      LAST_SYNC_FP = '';
      resetAllModules();
      render();
      syncData(false).then(() => render());
    } else if (JSON.stringify(ME) !== JSON.stringify(parsed.user)) {
      ME = parsed.user;
      SESSION_EXPIRES_AT = parsed.expiresAt || SESSION_EXPIRES_AT;
      render();
    }
  } catch {}
});
initThemeListener(() => { if (ME) { IS_BACKGROUND_REFRESH = true; render(); } });
initScriptEngine();

(async function init() {
  if (!isDemoMode()) {
    try {
      const cachedSite = localStorage.getItem('norin_site_config_v2');
      if (cachedSite) applySiteConfig(JSON.parse(cachedSite));
      const cachedScore = localStorage.getItem('norin_scoring_config_v1');
      if (cachedScore) applyScoringConfig(JSON.parse(cachedScore));
    } catch {}
  }
  Promise.all([
    api.fetchSiteConfig().then(c => { if (c) applySiteConfig(c); }).catch(() => {}),
    api.fetchScoringConfig().then(c => { if (c) applyScoringConfig(c); }).catch(() => {})
  ]).then(() => {
    if (ME) {
      IS_BACKGROUND_REFRESH = true;
      render();
    } else if (PUBLIC_VIEW === 'home') {
      render();
    }
  });

  const applyHashRoute = () => {
    const raw = (window.location.hash || '').replace(/^#/, '');
    if (!raw || !ME) return;
    const [r, idPart] = raw.split('/');
    const allowed = getAllowedRoutes(ME.role);
    if (allowed.includes(r)) {
      CUR_ROUTE = r;
      ROUTE_PARAMS = idPart ? { uid: Number(idPart) } : {};
    }
  };
  window.addEventListener('hashchange', () => {
    if (!ME) return;
    applyHashRoute();
    render();
  });

  if (isDemoMode()) {
    const qp = new URLSearchParams(window.location.search);
    const autoRole = qp.get('role');
    if (autoRole) {
      const res = await api.login(autoRole, 'Demo#2026');
      if (res?.ok && res.user) {
        ME = res.user;
        SESSION_EXPIRES_AT = res.expiresAt || null;
        await syncData(false);
        const targetRoute = qp.get('route');
        if (targetRoute && getAllowedRoutes(ME.role).includes(targetRoute)) CUR_ROUTE = targetRoute;
        render();
        return;
      }
    }
  }

  const sess = loadSession();
  if (sess?.user) {
    ME = sess.user;
    SESSION_EXPIRES_AT = sess.expiresAt;
    applyHashRoute();
    render();
    await syncData(false);
  }
  render();

  // Check for newer Android APK release once per session when running inside Capacitor APK
  const uaMatch = navigator.userAgent.match(/NorinIM-APK\/([\d.]+)/);
  const isAndroidApk = Boolean(window.Capacitor?.isNativePlatform?.() || uaMatch);
  if (isAndroidApk && !sessionStorage.getItem('norin_apk_upd_checked')) {
    sessionStorage.setItem('norin_apk_upd_checked', '1');
    const INSTALLED_APK_VER = uaMatch
      ? uaMatch[1]
      : (document.querySelector('meta[name="app-version"]')?.content || '2.1.2');
    const isNewerVer = (latest, cur) => {
      const a = String(latest || '').replace(/^v/i, '').split('.').map(n => parseInt(n, 10) || 0);
      const b = String(cur || '').replace(/^v/i, '').split('.').map(n => parseInt(n, 10) || 0);
      for (let i = 0; i < Math.max(a.length, b.length); i++) {
        if ((a[i] || 0) > (b[i] || 0)) return true;
        if ((a[i] || 0) < (b[i] || 0)) return false;
      }
      return false;
    };
    const fetchLatestApk = async () => {
      try {
        const res = await fetch('https://maktab-reyting.onrender.com/version.json', { cache: 'no-store' });
        if (res.ok) {
          const data = await res.json();
          const tag = data?.tag || (data?.version ? `v${data.version}` : '');
          if (tag && data?.apkUrl) return { tag, apkUrl: data.apkUrl };
        }
      } catch {}
      try {
        const res = await fetch('https://api.github.com/repos/omadify/Maktab/releases/latest', {
          headers: { Accept: 'application/vnd.github+json' }
        });
        if (!res.ok) return null;
        const rel = await res.json();
        const apk = (rel?.assets || []).find(a => /\.apk$/i.test(a.name));
        return rel?.tag_name && apk?.browser_download_url
          ? { tag: rel.tag_name, apkUrl: apk.browser_download_url }
          : null;
      } catch {
        return null;
      }
    };
    fetchLatestApk().then(async latest => {
      if (latest && isNewerVer(latest.tag, INSTALLED_APK_VER)) {
        const ok = await confirmDialog({
          title: `Yangi Android ilova (${latest.tag})`,
          message: 'Norin IM ilovasining yangi versiyasi chiqdi. Yangi APK faylini yuklab olishni xohlaysizmi?',
          confirmText: 'Yuklab olish',
          cancelText: 'Keyinroq'
        });
        if (ok) {
          const a = document.createElement('a');
          a.href = latest.apkUrl;
          a.target = '_blank';
          a.rel = 'noopener noreferrer';
          document.body.appendChild(a);
          a.click();
          a.remove();
        }
      }
    }).catch(() => {});
  }
})();

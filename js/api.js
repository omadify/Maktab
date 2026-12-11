// Hardened Supabase Data Access Layer V10: AbortController, Timeouts, File Magic Validation, V4+V6+V10 RPCs + Safe Demo Mode
import { CFG, detectClientMeta, tempPw } from './config.js';
import { isDemoMode, createDemoStore } from './demo.js';

let demoStore = null;
function getDemo() {
  if (!demoStore) demoStore = createDemoStore();
  return demoStore;
}

const SESSION_KEY = 'maktab_session_v4';
const DEMO_SESSION_KEY = 'maktab_demo_session_v4';
const LEGACY_KEY = 'maktab_user';
const REQUEST_TIMEOUT_MS = 15000;

let activeControllers = new Set();
let v4MigrationAvailable = null; // null = unknown, true = V4 RPCs active, false = legacy schema
let v6MigrationAvailable = null; // null = unknown, true = V6 RPCs active, false = V4/legacy only

export function isV4SecurityActive() {
  return v4MigrationAvailable === true;
}

export function isV6UpgradeActive() {
  return v6MigrationAvailable === true;
}

export function cancelPendingRequests() {
  for (const ctrl of activeControllers) {
    try { ctrl.abort(); } catch {}
  }
  activeControllers.clear();
}

function readStorageItem(key) {
  if (isDemoMode()) {
    try { return sessionStorage.getItem(DEMO_SESSION_KEY); } catch { return null; }
  }
  try {
    return localStorage.getItem(key);
  } catch {
    try { return sessionStorage.getItem(key); } catch { return null; }
  }
}

function writeStorageItem(key, val) {
  if (isDemoMode()) {
    try { sessionStorage.setItem(DEMO_SESSION_KEY, val); } catch {}
    return;
  }
  try {
    localStorage.setItem(key, val);
  } catch {
    try { sessionStorage.setItem(key, val); } catch {}
  }
}

function removeStorageItem(key) {
  if (isDemoMode()) {
    try { sessionStorage.removeItem(DEMO_SESSION_KEY); } catch {}
    return;
  }
  try { localStorage.removeItem(key); } catch {}
  try { sessionStorage.removeItem(key); } catch {}
}

export function saveSession(user, token = undefined, expiresAt = undefined) {
  if (!user) {
    removeStorageItem(SESSION_KEY);
    removeStorageItem(LEGACY_KEY);
    return;
  }
  const safeUser = {
    id: user.id,
    login: user.login,
    name: user.name,
    subject: user.subject,
    role: user.role,
    ranked: user.ranked,
    active: user.active,
    must_change: user.must_change,
    bio: user.bio || '',
    avatar_url: user.avatar_url || null,
    cover_style: user.cover_style || 'ocean-glass',
    cover_url: user.cover_url || null,
    phone: user.phone || '',
    telegram_handle: user.telegram_handle || '',
    contact_public: Boolean(user.contact_public),
    preferences: user.preferences || {},
    last_login_at: user.last_login_at || null
  };

  let existing = null;
  try {
    const raw = readStorageItem(SESSION_KEY);
    if (raw) existing = JSON.parse(raw);
  } catch {}

  const finalToken = token !== undefined ? token : (existing?.token || null);
  const finalExp = expiresAt !== undefined ? expiresAt : (existing?.expiresAt || null);

  if (finalToken) {
    writeStorageItem(SESSION_KEY, JSON.stringify({
      user: safeUser,
      token: finalToken,
      expiresAt: finalExp || new Date(Date.now() + 7 * 24 * 3600 * 1000).toISOString()
    }));
  }
}

export function loadSession() {
  try {
    const v4Raw = readStorageItem(SESSION_KEY);
    if (v4Raw) {
      const parsed = JSON.parse(v4Raw);
      if (parsed?.expiresAt && new Date(parsed.expiresAt).getTime() <= Date.now()) {
        saveSession(null);
        return null;
      }
      if (parsed?.user && parsed?.token) {
        v4MigrationAvailable = true;
        return { user: parsed.user, token: parsed.token, expiresAt: parsed.expiresAt };
      }
    }
    return null;
  } catch {
    return null;
  }
}

export function getSessionToken() {
  try {
    const raw = readStorageItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed?.expiresAt && new Date(parsed.expiresAt).getTime() <= Date.now()) {
      saveSession(null);
      return null;
    }
    return parsed?.token || null;
  } catch {
    return null;
  }
}

async function req(endpoint, options = {}) {
  const ctrl = new AbortController();
  activeControllers.add(ctrl);
  const timer = setTimeout(() => ctrl.abort('timeout'), options.timeout || REQUEST_TIMEOUT_MS);

  const url = `${CFG.SUPABASE_URL}/rest/v1/${endpoint}`;
  const headers = {
    apikey: CFG.SUPABASE_KEY,
    Authorization: `Bearer ${CFG.SUPABASE_KEY}`,
    'Content-Type': 'application/json',
    Prefer: 'return=representation',
    ...(options.headers || {})
  };

  try {
    const res = await fetch(url, { ...options, headers, signal: ctrl.signal });
    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      const err = new Error(`Server xatosi (${res.status}): ${errText || res.statusText}`);
      err.status = res.status;
      err.body = errText;
      throw err;
    }
    return res.status !== 204 ? res.json() : null;
  } catch (err) {
    if (err.name === 'AbortError' || err === 'timeout') {
      throw new Error('So‘rov vaqti tugadi yoki bekor qilindi. Internet aloqasini tekshiring.');
    }
    throw err;
  } finally {
    clearTimeout(timer);
    activeControllers.delete(ctrl);
  }
}

function isRpcMissing(err) {
  return err?.status === 404 || (err?.body || '').includes('PGRST202');
}

// Validate PDF / PNG / JPEG using real magic header bytes + extension + size
export async function validateProofFile(file) {
  if (!file) return;
  if (file.size > CFG.MAX_PROOF_BYTES) {
    throw new Error('Fayl hajmi 15 MB dan oshmasligi kerak.');
  }
  const ext = (file.name.split('.').pop() || '').toLowerCase();
  if (!['pdf', 'png', 'jpg', 'jpeg'].includes(ext)) {
    throw new Error('Faqat PDF, JPG yoki PNG formatdagi hujjatlar qabul qilinadi.');
  }
  const buf = new Uint8Array(await file.slice(0, 8).arrayBuffer());
  const isPdf = buf[0] === 0x25 && buf[1] === 0x50 && buf[2] === 0x44 && buf[3] === 0x46;
  const isPng = buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
  const isJpg = buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  if ((ext === 'pdf' && !isPdf) || (ext === 'png' && !isPng) || ((ext === 'jpg' || ext === 'jpeg') && !isJpg)) {
    throw new Error('Fayl tarkibi tanlangan formatga mos kelmadi.');
  }
}

// Validate Avatar / Cover image (PNG / JPEG / WEBP <= 5 MB)
export async function validateImageFile(file) {
  if (!file) return;
  if (file.size > 5 * 1024 * 1024) {
    throw new Error('Rasm hajmi 5 MB dan oshmasligi kerak.');
  }
  const ext = (file.name.split('.').pop() || '').toLowerCase();
  if (!['png', 'jpg', 'jpeg', 'webp'].includes(ext)) {
    throw new Error('Faqat PNG, JPG yoki WEBP formatdagi rasmlar qabul qilinadi.');
  }
  const buf = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  const isPng = buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
  const isJpg = buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  const isWebp = buf[0] === 0x52 && buf[1] === 0x49 && buf[2] === 0x46 && buf[3] === 0x46 && buf[8] === 0x57 && buf[9] === 0x45;
  if ((ext === 'png' && !isPng) || ((ext === 'jpg' || ext === 'jpeg') && !isJpg) || (ext === 'webp' && !isWebp)) {
    throw new Error('Rasm fayli buzilgan yoki formati noto‘g‘ri.');
  }
}

// Compute SHA-256 hex digest of an original File/Blob BEFORE compression
export async function computeFileHash(file) {
  if (!file) return null;
  const buffer = await file.arrayBuffer();
  const digest = await crypto.subtle.digest('SHA-256', buffer);
  return Array.from(new Uint8Array(digest))
    .map(b => b.toString(16).padStart(2, '0'))
    .join('');
}

// Client-side image compression via createImageBitmap() + canvas.toBlob()
export async function compressProofImage(file, { maxDim = 1920, quality = 0.82 } = {}) {
  if (!file || !file.type || !file.type.startsWith('image/')) return file;
  if (typeof createImageBitmap !== 'function' || typeof document === 'undefined') return file;
  let bitmap = null;
  try {
    bitmap = await createImageBitmap(file);
    const scale = Math.min(1, maxDim / Math.max(bitmap.width, bitmap.height));
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return file;
    const targetMime = file.type === 'image/png' && file.size < 350 * 1024 ? 'image/png' : 'image/jpeg';
    if (targetMime === 'image/jpeg') {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, width, height);
    }
    ctx.drawImage(bitmap, 0, 0, width, height);
    const blob = await new Promise(resolve => canvas.toBlob(resolve, targetMime, quality));
    if (!blob || blob.size >= file.size) return file;
    const baseName = file.name.replace(/\.[^.]+$/, '');
    const ext = targetMime === 'image/png' ? 'png' : 'jpg';
    return new File([blob], `${baseName}.${ext}`, { type: targetMime, lastModified: Date.now() });
  } catch {
    return file;
  } finally {
    if (bitmap && typeof bitmap.close === 'function') bitmap.close();
  }
}

export const api = {
  async login(login, pw) {
    if (isDemoMode()) {
      const res = getDemo().login(login, pw);
      if (!res.ok) return res;
      v4MigrationAvailable = true;
      v6MigrationAvailable = true;
      saveSession(res.user, res.token, res.expiresAt);
      return res;
    }
    const meta = detectClientMeta();
    try {
      const res = await req('rpc/auth_login', {
        method: 'POST',
        body: JSON.stringify({
          p_login: login,
          p_pw: pw,
          p_device: meta.device_type,
          p_browser: meta.browser,
          p_os: meta.os
        })
      });
      v4MigrationAvailable = true;
      if (!res || !res.ok) {
        return { ok: false, error: res?.error || 'Login yoki parol noto‘g‘ri.' };
      }
      saveSession(res.user, res.token, res.expires_at);
      return { ok: true, user: res.user, token: res.token, expiresAt: res.expires_at };
    } catch (err) {
      if (!isRpcMissing(err)) throw err;
      v4MigrationAvailable = false;
      v6MigrationAvailable = false;
      const rows = await req('rpc/login_user', {
        method: 'POST',
        body: JSON.stringify({ p_login: login, p_pw: pw })
      });
      const user = Array.isArray(rows) && rows.length > 0 ? rows[0] : null;
      if (!user) return { ok: false, error: 'Login yoki parol noto‘g‘ri.' };
      saveSession(user, null, null);
      return { ok: true, user, token: null };
    }
  },

  async logout() {
    const token = getSessionToken();
    cancelPendingRequests();
    if (!isDemoMode() && token && v4MigrationAvailable) {
      try {
        await req('rpc/auth_logout', {
          method: 'POST',
          body: JSON.stringify({ p_token: token })
        });
      } catch {}
    }
    saveSession(null);
  },

  async changePassword(uid, oldPw, newPw) {
    if (isDemoMode()) return true;
    const token = getSessionToken();
    if (!token) throw new Error('Sessiya yaroqsiz.');
    const res = await req('rpc/auth_change_password', {
      method: 'POST',
      body: JSON.stringify({ p_token: token, p_old_pw: oldPw, p_new_pw: newPw })
    });
    if (!res?.ok) throw new Error(res?.error || 'Joriy parol noto‘g‘ri.');
    return true;
  },

  async fetchWorkspaceData() {
    if (isDemoMode()) {
      const d = getDemo();
      v4MigrationAvailable = true;
      v6MigrationAvailable = true;
      return { me: d.getCurrentUser(), users: [...d.users], entries: [...d.entries], disciplineScores: [...(d.disciplineScores || [])] };
    }
    const token = getSessionToken();
    if (token) {
      try {
        const data = await req('rpc/get_workspace_data', {
          method: 'POST',
          body: JSON.stringify({ p_token: token })
        });
        v4MigrationAvailable = true;
        if (data?.me && ('bio' in data.me || 'cover_style' in data.me)) {
          v6MigrationAvailable = true;
        }
        return {
          me: data.me,
          users: (data.users || []).filter(u => u.role !== 'owner' && u.login !== 'owner'),
          entries: data.entries || [],
          disciplineScores: data.discipline_scores || []
        };
      } catch (err) {
        if (!isRpcMissing(err)) throw err;
        v4MigrationAvailable = false;
      }
    }
    v4MigrationAvailable = false;
    v6MigrationAvailable = false;
    const [users, entries] = await Promise.all([
      req('users?select=id,login,name,subject,role,ranked,active,must_change,created&order=id.asc'),
      req('entries?select=*&order=id.desc')
    ]);
    return { me: null, users: (users || []).filter(u => u.role !== 'owner' && u.login !== 'owner'), entries: entries || [], disciplineScores: [] };
  },

  async addDisciplineScore({ uid, dept_id, dept_name, pts, reason }) {
    if (isDemoMode()) {
      const d = getDemo();
      d.disciplineScores = d.disciplineScores || [];
      const row = {
        id: Date.now(),
        uid: Number(uid),
        dept_id,
        dept_name,
        pts: Number(pts),
        reason,
        created_by: d.getCurrentUser()?.id || null,
        created_by_name: d.getCurrentUser()?.name || 'Ma’muriyat',
        created_at: new Date().toISOString()
      };
      d.disciplineScores.unshift(row);
      return { ok: true, row };
    }
    const token = getSessionToken();
    if (!token) throw new Error('Sessiya yaroqsiz.');
    return req('rpc/add_discipline_score', {
      method: 'POST',
      body: JSON.stringify({
        p_token: token,
        p_uid: Number(uid),
        p_dept_id: String(dept_id || ''),
        p_dept_name: String(dept_name || ''),
        p_pts: Number(pts),
        p_reason: String(reason || '')
      })
    });
  },

  async deleteDisciplineScore(id) {
    if (isDemoMode()) {
      const d = getDemo();
      d.disciplineScores = (d.disciplineScores || []).filter(x => x.id !== id);
      return { ok: true };
    }
    const token = getSessionToken();
    if (!token) throw new Error('Sessiya yaroqsiz.');
    return req('rpc/delete_discipline_score', {
      method: 'POST',
      body: JSON.stringify({ p_token: token, p_id: Number(id) })
    });
  },

  async fetchAcademicArchives() {
    if (isDemoMode()) return { ok: true, archives: [] };
    const token = getSessionToken();
    if (!token) throw new Error('Sessiya yaroqsiz.');
    return req('rpc/get_academic_archives', {
      method: 'POST',
      body: JSON.stringify({ p_token: token })
    });
  },

  async archiveAcademicYear(yearLabel) {
    if (isDemoMode()) return { ok: true, year_label: yearLabel, entries_count: 0, discipline_count: 0 };
    const token = getSessionToken();
    if (!token) throw new Error('Sessiya yaroqsiz.');
    return req('rpc/archive_academic_year', {
      method: 'POST',
      body: JSON.stringify({ p_token: token, p_year_label: String(yearLabel || '').trim() })
    });
  },

  async checkDuplicateProof(fileHash) {
    if (!fileHash) return { duplicate: false };
    if (isDemoMode()) return getDemo().checkDuplicateProof(fileHash);
    const token = getSessionToken();
    if (!token || !v4MigrationAvailable) return { duplicate: false };
    try {
      const res = await req('rpc/check_duplicate_proof', {
        method: 'POST',
        body: JSON.stringify({ p_token: token, p_hash: fileHash })
      });
      return res || { duplicate: false };
    } catch {
      return { duplicate: false };
    }
  },

  async submitEntry(entry) {
    if (isDemoMode()) return getDemo().submitEntry(entry);
    const token = getSessionToken();
    if (token && v4MigrationAvailable) {
      return req('rpc/submit_entry', {
        method: 'POST',
        body: JSON.stringify({
          p_token: token,
          p_ind: entry.ind,
          p_type: entry.type,
          p_qty: entry.qty,
          p_descr: entry.descr,
          p_date: entry.date,
          p_fname: entry.fname || null,
          p_fpath: entry.fpath || null,
          p_file_hash: entry.file_hash || null
        })
      });
    }
    return req('entries', {
      method: 'POST',
      body: JSON.stringify(entry)
    });
  },

  async reviewEntry(id, status, note, revUid) {
    if (isDemoMode()) return getDemo().reviewEntry(id, status, note);
    const token = getSessionToken();
    if (token && v4MigrationAvailable) {
      const res = await req('rpc/review_entry_atomic', {
        method: 'POST',
        body: JSON.stringify({ p_token: token, p_entry_id: id, p_status: status, p_note: note || '' })
      });
      if (res && res.ok === false) throw new Error(res.error || 'Ariza allaqachon ko‘rib chiqilgan.');
      return res;
    }
    const updated = await req(`entries?id=eq.${id}&status=neq.${status}`, {
      method: 'PATCH',
      body: JSON.stringify({ status, note: note || '', rev: revUid })
    });
    if (!Array.isArray(updated) || updated.length === 0) {
      throw new Error('Ariza holati allaqachon o‘zgartirilgan.');
    }
    return updated;
  },

  async deleteEntry(id) {
    if (isDemoMode()) return getDemo().deleteEntry(id);
    const token = getSessionToken();
    if (!token) throw new Error('Sessiya yaroqsiz.');
    return req('rpc/delete_entry_safe', {
      method: 'POST',
      body: JSON.stringify({ p_token: token, p_entry_id: id })
    });
  },

  async createUsers(usersList) {
    if (isDemoMode()) return getDemo().createUsers(usersList).created;
    const token = getSessionToken();
    if (!token) throw new Error('Sessiya yaroqsiz.');
    const res = await req('rpc/admin_create_users', {
      method: 'POST',
      body: JSON.stringify({ p_token: token, p_users: usersList })
    });
    return res.created || [];
  },

  async updateUser(id, updates) {
    if (isDemoMode()) return getDemo().updateUser(id, updates);
    const token = getSessionToken();
    if (!token) throw new Error('Sessiya yaroqsiz.');
    return req('rpc/admin_update_user', {
      method: 'POST',
      body: JSON.stringify({ p_token: token, p_target_uid: id, p_updates: updates })
    });
  },

  async resetUserPassword(u) {
    if (isDemoMode()) return { ok: true, login: u.login, name: u.name, pw: 'Demo#2026' };
    const token = getSessionToken();
    if (!token) throw new Error('Sessiya yaroqsiz.');
    return req('rpc/admin_reset_password', {
      method: 'POST',
      body: JSON.stringify({ p_token: token, p_target_uid: u.id })
    });
  },

  async fetchMonitoringData(limit = 150) {
    if (isDemoMode()) {
      return {
        available: true,
        activities: [
          { id: 1, actor_uid: 1, actor_name: 'Alisher Xolmatov', actor_role: 'director', action: 'announcement_published', target_type: 'announcement', target_id: '1', outcome: 'success', created_at: new Date().toISOString(), metadata: {} },
          { id: 2, actor_uid: 3, actor_name: 'D.Rasulova', actor_role: 'reviewer', action: 'entry_approved', target_type: 'entry', target_id: '1003', outcome: 'success', created_at: new Date(Date.now() - 3600000).toISOString(), metadata: { ind: 18 } }
        ],
        logins: [
          { id: 1, uid: 1, login: 'direktor', user_name: 'Alisher Xolmatov', role: 'director', success: true, device_type: 'desktop', browser: 'Chrome', os: 'Windows', created_at: new Date().toISOString() },
          { id: 2, uid: 101, login: 'a.karimov', user_name: 'Azizbek Karimov', role: 'teacher', success: true, device_type: 'mobile', browser: 'Safari', os: 'iOS', created_at: new Date(Date.now() - 1800000).toISOString() }
        ],
        presence: [
          { uid: 1, name: 'Alisher Xolmatov', login: 'direktor', role: 'director', subject: 'Maktab direktori', active: 1, last_seen_at: new Date().toISOString(), last_login_at: new Date().toISOString(), active_sessions: 1 },
          { uid: 101, name: 'Azizbek Karimov', login: 'a.karimov', role: 'teacher', subject: '10-A | Matematika', active: 1, last_seen_at: new Date(Date.now() - 60000).toISOString(), last_login_at: new Date(Date.now() - 1800000).toISOString(), active_sessions: 1 }
        ],
        serverTime: new Date().toISOString()
      };
    }
    const token = getSessionToken();
    if (!token) return { available: false, activities: [], logins: [], presence: [] };
    try {
      const res = await req('rpc/get_monitoring_data', {
        method: 'POST',
        body: JSON.stringify({ p_token: token, p_limit: limit })
      });
      return {
        available: true,
        activities: (res.activities || []).filter(a => a.actor_role !== 'owner'),
        logins: (res.logins || []).filter(l => l.role !== 'owner' && String(l.login || '').toLowerCase() !== 'owner'),
        presence: (res.presence || []).filter(p => p.role !== 'owner' && String(p.login || '').toLowerCase() !== 'owner'),
        serverTime: res.server_time
      };
    } catch (err) {
      if (isRpcMissing(err)) return { available: false, activities: [], logins: [], presence: [] };
      throw err;
    }
  },

  async heartbeatPresence() {
    if (isDemoMode()) return;
    const token = getSessionToken();
    if (!token || !v4MigrationAvailable) return null;
    try {
      return await req('rpc/heartbeat_presence', {
        method: 'POST',
        body: JSON.stringify({ p_token: token })
      });
    } catch {
      return null;
    }
  },

  async fetchNotifications() {
    if (isDemoMode()) return [];
    const token = getSessionToken();
    if (!token || !v4MigrationAvailable) return [];
    try {
      const rows = await req('rpc/get_user_notifications', {
        method: 'POST',
        body: JSON.stringify({ p_token: token })
      });
      return Array.isArray(rows) ? rows : [];
    } catch {
      return [];
    }
  },

  async markNotificationRead(id = null) {
    if (isDemoMode()) return;
    const token = getSessionToken();
    if (!token || !v4MigrationAvailable) return false;
    try {
      return await req('rpc/mark_notification_read', {
        method: 'POST',
        body: JSON.stringify({ p_token: token, p_id: id })
      });
    } catch {
      return false;
    }
  },

  /* ========================================================================
     V6 PROFILE, SESSIONS, PERSONAL ACTIVITY, APPEALS & DEVELOPMENT PLAN RPCs
     ======================================================================== */
  async updateMyProfile(updates) {
    if (isDemoMode()) {
      const me = getDemo().getCurrentUser();
      if (me) Object.assign(me, updates);
      return { ok: true };
    }
    const token = getSessionToken();
    if (!token) throw new Error('V6 profil tahrirlash uchun server sessiyasi talab qilinadi.');
    try {
      const res = await req('rpc/update_my_profile', {
        method: 'POST',
        body: JSON.stringify({ p_token: token, p_updates: updates })
      });
      v6MigrationAvailable = true;
      return res;
    } catch (err) {
      if (isRpcMissing(err)) {
        v6MigrationAvailable = false;
        throw new Error('V6 profil migratsiyasi (20261127_v6_platform_upgrade.sql) hali bazada qo‘llanmagan.');
      }
      throw err;
    }
  },

  async updateMyPreferences(prefs) {
    if (isDemoMode()) {
      const me = getDemo().getCurrentUser();
      if (me) me.preferences = { ...(me.preferences || {}), ...prefs };
      return { ok: true };
    }
    const token = getSessionToken();
    if (!token || !v4MigrationAvailable) return { ok: false, skipped: true };
    try {
      return await req('rpc/update_my_preferences', {
        method: 'POST',
        body: JSON.stringify({ p_token: token, p_prefs: prefs })
      });
    } catch {
      return { ok: false };
    }
  },

  async fetchMySessions() {
    if (isDemoMode()) {
      return { available: true, rows: [{ id: 'demo-sess-1', device_type: 'desktop', browser: 'Chrome', os: 'Linux', created_at: new Date().toISOString(), last_seen_at: new Date().toISOString(), expires_at: new Date(Date.now() + 12 * 3600000).toISOString(), is_current: true }] };
    }
    const token = getSessionToken();
    if (!token) return { available: false, rows: [] };
    try {
      const rows = await req('rpc/get_my_sessions', {
        method: 'POST',
        body: JSON.stringify({ p_token: token })
      });
      v6MigrationAvailable = true;
      return { available: true, rows: Array.isArray(rows) ? rows : [] };
    } catch (err) {
      if (isRpcMissing(err)) return { available: false, rows: [] };
      throw err;
    }
  },

  async revokeMySession(sessionId) {
    if (isDemoMode()) return { ok: true };
    const token = getSessionToken();
    if (!token) throw new Error('Sessiya topilmadi.');
    return req('rpc/revoke_my_session', {
      method: 'POST',
      body: JSON.stringify({ p_token: token, p_session_id: sessionId })
    });
  },

  async fetchMyActivity(limit = 120) {
    if (isDemoMode()) return { available: true, rows: [] };
    const token = getSessionToken();
    if (!token) return { available: false, rows: [] };
    try {
      const rows = await req('rpc/get_my_activity', {
        method: 'POST',
        body: JSON.stringify({ p_token: token, p_limit: limit })
      });
      v6MigrationAvailable = true;
      return { available: true, rows: Array.isArray(rows) ? rows : [] };
    } catch (err) {
      if (isRpcMissing(err)) {
        v6MigrationAvailable = false;
        return { available: false, rows: [] };
      }
      throw err;
    }
  },

  async fetchAppeals() {
    if (isDemoMode()) return { available: true, rows: [...getDemo().appeals] };
    const token = getSessionToken();
    if (!token) return { available: false, rows: [] };
    try {
      const rows = await req('rpc/get_appeals', {
        method: 'POST',
        body: JSON.stringify({ p_token: token })
      });
      v6MigrationAvailable = true;
      return { available: true, rows: Array.isArray(rows) ? rows : [] };
    } catch (err) {
      if (isRpcMissing(err)) {
        v6MigrationAvailable = false;
        return { available: false, rows: [] };
      }
      throw err;
    }
  },

  async createAppeal({ entry_id = null, ind = null, category = 'evaluation_review', subject, message, attachment_name = null, attachment_url = null }) {
    if (isDemoMode()) return getDemo().createAppeal({ entry_id, ind, category, subject, message, attachment_name, attachment_url });
    const token = getSessionToken();
    if (!token) throw new Error('Murojaat yuborish uchun server sessiyasi talab qilinadi.');
    return req('rpc/create_appeal', {
      method: 'POST',
      body: JSON.stringify({
        p_token: token,
        p_entry_id: entry_id,
        p_ind: ind,
        p_category: category,
        p_subject: subject,
        p_message: message,
        p_att_name: attachment_name,
        p_att_url: attachment_url
      })
    });
  },

  async addAppealMessage(appealId, body, attachmentName = null, attachmentUrl = null) {
    if (isDemoMode()) return getDemo().addAppealMessage(appealId, body);
    const token = getSessionToken();
    if (!token) throw new Error('Sessiya yaroqsiz.');
    return req('rpc/add_appeal_message', {
      method: 'POST',
      body: JSON.stringify({
        p_token: token,
        p_appeal_id: appealId,
        p_body: body,
        p_att_name: attachmentName,
        p_att_url: attachmentUrl
      })
    });
  },

  async updateAppealStatus(appealId, status, note = '', escalate = false) {
    if (isDemoMode()) return getDemo().updateAppealStatus(appealId, status, note, escalate);
    const token = getSessionToken();
    if (!token) throw new Error('Sessiya yaroqsiz.');
    return req('rpc/update_appeal_status', {
      method: 'POST',
      body: JSON.stringify({
        p_token: token,
        p_appeal_id: appealId,
        p_status: status,
        p_note: note,
        p_escalate: Boolean(escalate)
      })
    });
  },

  async fetchDevGoals() {
    if (isDemoMode()) return { available: true, rows: [...getDemo().devGoals] };
    const token = getSessionToken();
    if (!token) return { available: false, rows: [] };
    try {
      const rows = await req('rpc/get_dev_goals', {
        method: 'POST',
        body: JSON.stringify({ p_token: token })
      });
      v6MigrationAvailable = true;
      return { available: true, rows: Array.isArray(rows) ? rows : [] };
    } catch (err) {
      if (isRpcMissing(err)) {
        v6MigrationAvailable = false;
        return { available: false, rows: [] };
      }
      throw err;
    }
  },

  async upsertDevGoal(goal) {
    if (isDemoMode()) return getDemo().upsertDevGoal(goal);
    const token = getSessionToken();
    if (!token) throw new Error('Sessiya yaroqsiz.');
    return req('rpc/upsert_dev_goal', {
      method: 'POST',
      body: JSON.stringify({ p_token: token, p_goal: goal })
    });
  },

  async deleteDevGoal(goalId) {
    if (isDemoMode()) return getDemo().deleteDevGoal(goalId);
    const token = getSessionToken();
    if (!token) throw new Error('Sessiya yaroqsiz.');
    return req('rpc/delete_dev_goal', {
      method: 'POST',
      body: JSON.stringify({ p_token: token, p_goal_id: goalId })
    });
  },

  async upsertDevTask(task) {
    if (isDemoMode()) return getDemo().upsertDevTask(task);
    const token = getSessionToken();
    if (!token) throw new Error('Sessiya yaroqsiz.');
    return req('rpc/upsert_dev_task', {
      method: 'POST',
      body: JSON.stringify({ p_token: token, p_task: task })
    });
  },

  async deleteDevTask(taskId) {
    if (isDemoMode()) return getDemo().deleteDevTask(taskId);
    const token = getSessionToken();
    if (!token) throw new Error('Sessiya yaroqsiz.');
    return req('rpc/delete_dev_task', {
      method: 'POST',
      body: JSON.stringify({ p_token: token, p_task_id: taskId })
    });
  },

  /* ========================================================================
     V10 PUBLIC HOMEPAGE, E'LONLAR & DECISION REVERSAL RPCs
     ======================================================================== */
  async fetchPublicHomepageData() {
    if (isDemoMode()) {
      const d = getDemo();
      return {
        available: true,
        config: d.publicConfig,
        announcements: d.announcements.filter(a => a.status === 'published' && a.is_public),
        stats: {
          teachers_count: d.users.filter(u => u.active && u.ranked && u.role === 'teacher').length,
          approved_count: d.entries.filter(e => e.status === 'approved').length,
          indicators_count: 15,
          uncapped: true
        }
      };
    }
    try {
      const res = await req('rpc/get_public_homepage_data', {
        method: 'POST',
        body: JSON.stringify({})
      });
      return {
        available: true,
        config: res?.config || {},
        announcements: Array.isArray(res?.announcements) ? res.announcements : [],
        stats: res?.stats || { teachers_count: null, approved_count: null, indicators_count: 15, uncapped: true }
      };
    } catch {
      return {
        available: false,
        config: {
          school_name: 'Norin tuman ixtisoslashtirilgan maktabi',
          tagline: '26-AF buyruq asosidagi pedagoglar samaradorligi va reyting platformasi',
          intro: 'O‘qituvchilar salohiyati, o‘quvchilar natijalari va fan bo‘yicha faollikni shaffof, adolatli va hujjatlashtirilgan tarzda baholash ekotizimi.'
        },
        announcements: [],
        stats: { teachers_count: null, approved_count: null, indicators_count: 15, uncapped: true }
      };
    }
  },

  async fetchAnnouncements() {
    if (isDemoMode()) {
      return { available: true, rows: [...getDemo().announcements] };
    }
    const token = getSessionToken();
    if (!token) return { available: false, rows: [] };
    try {
      const rows = await req('rpc/get_announcements', {
        method: 'POST',
        body: JSON.stringify({ p_token: token })
      });
      return { available: true, rows: Array.isArray(rows) ? rows : [] };
    } catch (err) {
      if (isRpcMissing(err)) return { available: false, rows: [] };
      throw err;
    }
  },

  async upsertAnnouncement(data) {
    if (isDemoMode()) return getDemo().upsertAnnouncement(data);
    const token = getSessionToken();
    if (!token) throw new Error('Sessiya yaroqsiz.');
    return req('rpc/upsert_announcement', {
      method: 'POST',
      body: JSON.stringify({ p_token: token, p_data: data })
    });
  },

  async deleteAnnouncement(id) {
    if (isDemoMode()) return getDemo().deleteAnnouncement(id);
    const token = getSessionToken();
    if (!token) throw new Error('Sessiya yaroqsiz.');
    return req('rpc/delete_announcement', {
      method: 'POST',
      body: JSON.stringify({ p_token: token, p_id: id })
    });
  },

  async updatePublicHomepageConfig(config) {
    if (isDemoMode()) {
      Object.assign(getDemo().publicConfig, config);
      return { ok: true, config: getDemo().publicConfig };
    }
    const token = getSessionToken();
    if (!token) throw new Error('Sessiya yaroqsiz.');
    return req('rpc/update_public_homepage_config', {
      method: 'POST',
      body: JSON.stringify({ p_token: token, p_config: config })
    });
  },

  async revertEntryDecision(id, note) {
    if (isDemoMode()) return getDemo().revertEntry(id, note);
    const token = getSessionToken();
    if (!token) throw new Error('Sessiya yaroqsiz.');
    const res = await req('rpc/revert_entry_decision', {
      method: 'POST',
      body: JSON.stringify({ p_token: token, p_entry_id: id, p_note: note })
    });
    if (res && res.ok === false) throw new Error(res.error || 'Qarorni bekor qilib bo‘lmadi.');
    return res;
  },

  /* ========================================================================
     DYNAMIC SCORING CONFIGURATION (Director-Managed)
     ======================================================================== */
  async fetchScoringConfig() {
    const localKey = 'norin_scoring_config_v1';
    const readLocal = () => {
      try {
        const raw = localStorage.getItem(localKey);
        return raw ? JSON.parse(raw) : null;
      } catch {
        return null;
      }
    };
    if (isDemoMode()) return readLocal();
    try {
      const res = await req('rpc/get_scoring_config', {
        method: 'POST',
        body: JSON.stringify({})
      });
      if (res && typeof res === 'object' && Object.keys(res).length > 0) {
        try { localStorage.setItem(localKey, JSON.stringify(res)); } catch {}
        return res;
      }
      return readLocal();
    } catch {
      return readLocal();
    }
  },

  async saveScoringConfig(cfg) {
    const localKey = 'norin_scoring_config_v1';
    try { localStorage.setItem(localKey, JSON.stringify(cfg)); } catch {}
    if (isDemoMode()) return { ok: true, local: true };
    const token = getSessionToken();
    if (!token) throw new Error('Sessiya yaroqsiz.');
    try {
      const res = await req('rpc/save_scoring_config', {
        method: 'POST',
        body: JSON.stringify({ p_token: token, p_config: cfg })
      });
      if (res && res.ok === false) throw new Error(res.error || 'Ballar konfiguratsiyasini saqlab bo‘lmadi.');
      return res || { ok: true };
    } catch (err) {
      if (isRpcMissing(err)) {
        return { ok: true, localOnly: true };
      }
      throw err;
    }
  },

  /* ========================================================================
     DYNAMIC SITE CONFIG (Owner No-Code Studio)
     ======================================================================== */
  async fetchSiteConfig() {
    const localKey = 'norin_site_config_v2';
    const readLocal = () => {
      try {
        const raw = localStorage.getItem(localKey);
        return raw ? JSON.parse(raw) : null;
      } catch {
        return null;
      }
    };
    if (isDemoMode()) return readLocal();
    try {
      const res = await req('rpc/get_site_config', {
        method: 'POST',
        body: JSON.stringify({})
      });
      if (res && typeof res === 'object' && Object.keys(res).length > 0) {
        try { localStorage.setItem(localKey, JSON.stringify(res)); } catch {}
        return res;
      }
      return readLocal();
    } catch {
      return readLocal();
    }
  },

  async saveSiteConfig(cfg) {
    const localKey = 'norin_site_config_v2';
    try { localStorage.setItem(localKey, JSON.stringify(cfg)); } catch {}
    if (isDemoMode()) return { ok: true, local: true };
    const token = getSessionToken();
    if (!token) throw new Error('Sessiya yaroqsiz.');
    try {
      const res = await req('rpc/save_site_config', {
        method: 'POST',
        body: JSON.stringify({ p_token: token, p_config: cfg })
      });
      if (res && res.ok === false) throw new Error(res.error || 'Sayt sozlamalarini saqlab bo‘lmadi.');
      return res || { ok: true };
    } catch (err) {
      if (isRpcMissing(err)) {
        return { ok: true, localOnly: true };
      }
      throw err;
    }
  },

  /* ========================================================================
     STORAGE HELPERS (PROOFS, AVATARS, COVERS)
     ======================================================================== */
  async uploadProofFile(file) {
    await validateProofFile(file);
    return this._uploadToStorage(file, '');
  },

  async uploadProfileMedia(blobOrFile, folder = 'avatars') {
    if (blobOrFile instanceof File) {
      await validateImageFile(blobOrFile);
    }
    return this._uploadToStorage(blobOrFile, `${folder}/`);
  },

  async _uploadToStorage(fileOrBlob, prefix = '') {
    const origName = fileOrBlob.name || (fileOrBlob.type === 'image/jpeg' ? 'image.jpg' : 'image.png');
    if (isDemoMode()) {
      return { fname: origName, fpath: null, objectName: null, demo: true };
    }
    const ext = (origName.split('.').pop() || 'png').toLowerCase();
    const rand = new Uint8Array(6);
    globalThis.crypto.getRandomValues(rand);
    const hex = Array.from(rand, b => b.toString(16).padStart(2, '0')).join('');
    const cleanName = `${prefix}${Date.now()}_${hex}.${ext}`;
    const uploadUrl = `${CFG.SUPABASE_URL}/storage/v1/object/${CFG.STORAGE_BUCKET}/${cleanName}`;

    const ac = new AbortController();
    const timer = setTimeout(() => ac.abort(), 30000);
    let res;
    try {
      res = await fetch(uploadUrl, {
        method: 'POST',
        headers: {
          apikey: CFG.SUPABASE_KEY,
          Authorization: `Bearer ${CFG.SUPABASE_KEY}`,
          'Content-Type': fileOrBlob.type || 'application/octet-stream'
        },
        body: fileOrBlob,
        signal: ac.signal
      });
    } finally {
      clearTimeout(timer);
    }
    if (!res.ok) {
      throw new Error('Faylni bulutli saqlashga yuklashda xatolik yuz berdi.');
    }
    const publicUrl = `${CFG.SUPABASE_URL}/storage/v1/object/public/${CFG.STORAGE_BUCKET}/${cleanName}`;
    return { fname: origName, fpath: publicUrl, objectName: cleanName };
  },

  async deleteProofObject(objectName) {
    if (!objectName || isDemoMode()) return;
    try {
      await fetch(`${CFG.SUPABASE_URL}/storage/v1/object/${CFG.STORAGE_BUCKET}/${objectName}`, {
        method: 'DELETE',
        headers: {
          apikey: CFG.SUPABASE_KEY,
          Authorization: `Bearer ${CFG.SUPABASE_KEY}`
        }
      });
    } catch {}
  }
};

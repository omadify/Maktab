// Safe Synthetic Staging / Demo Store (No production writes, clearly labeled in UI)
import { IMAP, calcAuthoritativePts } from './config.js';

const DEMO_FLAG_KEY = 'maktab_demo_mode';

export function isDemoMode() {
  try {
    if (typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('demo') === '1') {
      sessionStorage.setItem(DEMO_FLAG_KEY, '1');
      return true;
    }
    return sessionStorage.getItem(DEMO_FLAG_KEY) === '1';
  } catch {
    return false;
  }
}

export function setDemoMode(enabled) {
  try {
    if (enabled) sessionStorage.setItem(DEMO_FLAG_KEY, '1');
    else sessionStorage.removeItem(DEMO_FLAG_KEY);
  } catch {}
}

export function createDemoStore() {
  const nowIso = () => new Date().toISOString();
  const daysAgo = d => new Date(Date.now() - d * 86400000).toISOString().slice(0, 10);

  const users = [
    { id: 1, login: 'direktor', name: 'Alisher Xolmatov', subject: 'Maktab direktori', role: 'director', ranked: 0, active: 1, must_change: 0, bio: 'Norin tuman ixtisoslashtirilgan maktabi direktori', cover_style: 'ocean-glass', contact_public: true, phone: '', telegram_handle: '', preferences: {} },
    { id: 2, login: 'it_admin', name: 'Hasanboy Toshboyev', subject: 'IT mutaxassis', role: 'it_admin', ranked: 0, active: 1, must_change: 0, bio: 'Axborot texnologiyalari va tizim xavfsizligi mutaxassisi', cover_style: 'indigo-slate', contact_public: false, phone: '', telegram_handle: '', preferences: {} },
    { id: 3, login: 'd.rasulova', name: 'D.Rasulova', subject: 'Mas’ul baholovchi', role: 'reviewer', ranked: 0, active: 1, must_change: 0, bio: '26-AF mezonlari bo‘yicha mas’ul ekspert', cover_style: 'emerald-mist', contact_public: false, phone: '', telegram_handle: '', preferences: {} },
    { id: 4, login: 'n.meliboyeva', name: 'N.Meliboyeva', subject: 'Mas’ul baholovchi', role: 'reviewer', ranked: 0, active: 1, must_change: 0, bio: 'Ilmiy daraja va malaka oshirish bo‘yicha ekspert', cover_style: 'warm-sand', contact_public: false, phone: '', telegram_handle: '', preferences: {} },
    { id: 101, login: 'a.karimov', name: 'Azizbek Karimov', subject: '10-A | Matematika', role: 'teacher', ranked: 1, active: 1, must_change: 0, bio: 'Oliy toifali matematika o‘qituvchisi, olimpiada murabbiyi.', cover_style: 'ocean-glass', contact_public: true, phone: '', telegram_handle: 'azizbek_math', preferences: {} },
    { id: 102, login: 'm.aliyeva', name: 'Malika Aliyeva', subject: '11-B | Ingliz tili', role: 'teacher', ranked: 1, active: 1, must_change: 0, bio: 'C1 darajali ingliz tili ustozi, IELTS trener.', cover_style: 'midnight-aurora', contact_public: false, phone: '', telegram_handle: '', preferences: {} },
    { id: 103, login: 's.rahimov', name: 'Sardor Rahimov', subject: '9-A | Fizika', role: 'teacher', ranked: 1, active: 1, must_change: 0, bio: 'STEAM va robototexnika to‘garagi rahbari.', cover_style: 'emerald-mist', contact_public: false, phone: '', telegram_handle: '', preferences: {} },
    { id: 104, login: 'n.tursunova', name: 'Nilufar Tursunova', subject: '8-B | Biologiya', role: 'teacher', ranked: 1, active: 1, must_change: 0, bio: 'Biologiya fani o‘qituvchisi.', cover_style: 'warm-sand', contact_public: false, phone: '', telegram_handle: '', preferences: {} }
  ];

  const entries = [
    { id: 1001, uid: 101, ind: 2, type: 'Oliy toifa', qty: 1, pts: 5, descr: 'Oliy malaka toifasi attestatsiya guvohnomasi', date: daysAgo(45), fname: 'attestatsiya.pdf', fpath: null, status: 'approved', rev: 4, note: 'Tasdiqlandi', created: Date.now() / 1000 - 3888000 },
    { id: 1002, uid: 101, ind: 14, type: 'Respublika g‘olibi', qty: 2, pts: 6, descr: 'Respublika fan olimpiadasida 2 nafar sovrindor o‘quvchi', date: daysAgo(25), fname: 'olimpiada.pdf', fpath: null, status: 'approved', rev: 3, note: 'Hujjat to‘liq', created: Date.now() / 1000 - 2160000 },
    { id: 1003, uid: 101, ind: 18, type: '90% va yuqori (sinf/chorak)', qty: 3, pts: 12, descr: '10-A, 10-B va 11-A sinflarida 1-chorak o‘zlashtirish', date: daysAgo(12), fname: 'chsb.pdf', fpath: null, status: 'approved', rev: 3, note: '', created: Date.now() / 1000 - 1036800 },
    { id: 1004, uid: 101, ind: 7, type: 'Metodik qo‘llanma', qty: 1, pts: 4, descr: 'Olimpiada masalalari to‘plami metodik qo‘llanmasi', date: daysAgo(3), fname: 'qollanma.pdf', fpath: null, status: 'pending', rev: null, note: '', created: Date.now() / 1000 - 259200 },
    { id: 1005, uid: 102, ind: 3, type: 'Xalqaro sertifikat', qty: 1, pts: 5, descr: 'IELTS 8.0 xalqaro sertifikat', date: daysAgo(30), fname: 'ielts.pdf', fpath: null, status: 'approved', rev: 3, note: '', created: Date.now() / 1000 - 2592000 },
    { id: 1006, uid: 102, ind: 21, type: 'Xalqaro sertifikat (o‘quvchi uchun)', qty: 3, pts: 9, descr: '3 nafar o‘quvchi IELTS 7.0+ oldi', date: daysAgo(15), fname: 'students_ielts.pdf', fpath: null, status: 'approved', rev: 3, note: '', created: Date.now() / 1000 - 1296000 },
    { id: 1007, uid: 103, ind: 16, type: 'Tanlov g‘olibi', qty: 1, pts: 5, descr: 'STEAM loyihalar tanlovi viloyat bosqichi g‘olibi', date: daysAgo(10), fname: 'steam.pdf', fpath: null, status: 'approved', rev: 3, note: '', created: Date.now() / 1000 - 864000 },
    { id: 1008, uid: 103, ind: 6, type: 'Viloyat g‘olibi', qty: 1, pts: 2, descr: 'Yilning eng yaxshi fizika o‘qituvchisi tanlovi', date: daysAgo(2), fname: 'tanlov.pdf', fpath: null, status: 'pending', rev: null, note: '', created: Date.now() / 1000 - 172800 },
    { id: 1009, uid: 104, ind: 5, type: 'Malaka oshirish kursi', qty: 1, pts: 2, descr: 'Biologiya fani bo‘yicha 36 soatlik malaka oshirish', date: daysAgo(18), fname: 'malaka.pdf', fpath: null, status: 'approved', rev: 4, note: '', created: Date.now() / 1000 - 1555200 }
  ];

  const announcements = [
    {
      id: 1,
      title: '26-AF buyruq asosidagi choraklik hujjatlarni topshirish muddati',
      body: 'Barcha fan o‘qituvchilaridan joriy oyning 20-sanasiga qadar tasdiqlovchi hujjatlarni (PDF/skan) platformaga yuklashlari so‘raladi. Mas’ul ekspertlar 25-sanaga qadar ko‘rib chiqadilar.',
      audience: 'all',
      priority: 'important',
      status: 'published',
      is_public: true,
      publish_at: nowIso(),
      expires_at: null,
      author_uid: 1,
      author_name: 'Alisher Xolmatov',
      created_at: nowIso()
    },
    {
      id: 2,
      title: 'Mas’ul baholovchilar kengashi yig‘ilishi',
      body: 'Juma kuni soat 14:00 da metodika xonasida 26-AF indikatorlari bo‘yicha apellyatsiyalarni ko‘rib chiqish yig‘ilishi bo‘lib o‘tadi.',
      audience: 'reviewers',
      priority: 'normal',
      status: 'published',
      is_public: false,
      publish_at: nowIso(),
      expires_at: null,
      author_uid: 1,
      author_name: 'Alisher Xolmatov',
      created_at: nowIso()
    }
  ];

  const appeals = [
    {
      id: 1,
      uid: 101,
      user_name: 'Azizbek Karimov',
      user_subject: '10-A | Matematika',
      entry_id: 1004,
      ind: 7,
      category: 'evaluation_review',
      subject: 'Metodik qo‘llanma bo‘yicha qo‘shimcha izoh',
      message: 'Fan kengashi bayonnomasi 2-betiga ilova qilingan, ko‘rib chiqishingizni so‘rayman.',
      status: 'new',
      escalated_to_director: false,
      resolution_note: '',
      created_at: nowIso(),
      updated_at: nowIso(),
      messages: []
    }
  ];

  const devGoals = [
    {
      id: 1,
      uid: 101,
      title: 'Xalqaro olimpiada ishtirokchisini tayyorlash',
      section: 'B',
      ind: 14,
      target_date: '2026-12-25',
      description: '10-A sinf o‘quvchilari bilan haftalik qo‘shimcha mashg‘ulotlar olib borish.',
      status: 'active',
      created_at: nowIso(),
      tasks: [
        { id: 1, goal_id: 1, title: 'Saralash testlarini o‘tkazish', done: true, due_date: '2026-12-01' },
        { id: 2, goal_id: 1, title: 'Viloyat bosqichiga tayyorgarlik', done: false, due_date: '2026-12-15' }
      ]
    }
  ];

  const publicConfig = {
    school_name: 'Norin tuman ixtisoslashtirilgan maktabi',
    tagline: '26-AF buyruq asosidagi pedagoglar samaradorligi va reyting platformasi',
    intro: 'O‘qituvchilar salohiyati, o‘quvchilar yutuqlari va fan bo‘yicha faollikni shaffof, adolatli va hujjatlashtirilgan tarzda baholash ekotizimi.',
    address: 'Namangan viloyati, Norin tumani',
    phone: '',
    email: '',
    leadership_note: 'Maktab ma’muriyati va mas’ul baholovchilar kengashi'
  };

  const hiddenOwner = {
    id: 999999,
    login: 'owner',
    name: 'Platforma egasi',
    subject: 'Bosh boshqaruv',
    role: 'owner',
    ranked: 0,
    active: 1,
    must_change: 0,
    bio: '',
    cover_style: 'midnight-aurora',
    contact_public: false,
    phone: '',
    telegram_handle: '',
    preferences: {}
  };

  let currentUser = users[0];

  return {
    users,
    entries,
    announcements,
    appeals,
    devGoals,
    publicConfig,
    getCurrentUser: () => currentUser,
    login(login, pw) {
      const clean = String(login || '').trim().toLowerCase();
      if (clean === 'owner') {
        if (String(pw || '') !== 'Demo#2026') {
          return { ok: false, error: 'Login yoki parol noto‘g‘ri.' };
        }
        currentUser = hiddenOwner;
        return { ok: true, user: hiddenOwner, token: 'demo-token-owner', expiresAt: new Date(Date.now() + 12 * 3600000).toISOString() };
      }
      const found = users.find(u => u.login.toLowerCase() === clean);
      if (!found) return { ok: false, error: 'Demo rejimida login topilmadi (masalan: direktor, a.karimov, d.rasulova, it_admin).' };
      currentUser = found;
      return { ok: true, user: found, token: `demo-token-${found.role}`, expiresAt: new Date(Date.now() + 12 * 3600000).toISOString() };
    },
    checkDuplicateProof(fileHash) {
      if (!fileHash) return { duplicate: false };
      const match = entries.find(e => e.file_hash === fileHash && e.status !== 'rejected');
      return match ? { duplicate: true, entry_id: match.id } : { duplicate: false };
    },
    submitEntry(entry) {
      const pts = calcAuthoritativePts(entry.ind, entry.type, entry.qty);
      if (pts === null) throw new Error('Noto‘g‘ri indikator yoki miqdor');
      if (entry.file_hash && entries.some(e => e.file_hash === entry.file_hash && e.status !== 'rejected')) {
        throw new Error('Bu tasdiqlovchi hujjat avval yuklangan (dublikat fayl).');
      }
      const id = Math.max(1000, ...entries.map(e => e.id)) + 1;
      entries.unshift({
        id,
        uid: currentUser.id,
        ind: Number(entry.ind),
        type: entry.type,
        qty: Number(entry.qty),
        pts,
        descr: entry.descr,
        date: entry.date,
        fname: entry.fname || null,
        fpath: entry.fpath || null,
        file_hash: entry.file_hash || null,
        status: 'pending',
        rev: null,
        note: '',
        created: Date.now() / 1000
      });
      return { ok: true, id, pts };
    },
    reviewEntry(id, status, note) {
      const item = entries.find(e => e.id === Number(id));
      if (!item) throw new Error('Ariza topilmadi');
      if (!['director', 'owner', 'reviewer'].includes(currentUser.role)) {
        throw new Error('Tasdiqlash huquqi mavjud emas');
      }
      if (item.status !== 'pending') {
        throw new Error('Bu ariza bo‘yicha qaror allaqachon qabul qilingan.');
      }
      if (currentUser.role === 'reviewer') {
        if (!IMAP[item.ind]?.resp.includes(currentUser.name)) {
          throw new Error('Ushbu indikator sizga biriktirilmagan');
        }
        if (item.uid === currentUser.id) {
          throw new Error('O‘z yutug‘ingizni tasdiqlay olmaysiz');
        }
      }
      item.status = status;
      item.note = note || '';
      item.rev = currentUser.id;
      return { ok: true };
    },
    deleteEntry(id) {
      const idx = entries.findIndex(e => e.id === Number(id));
      if (idx >= 0) entries.splice(idx, 1);
      return { ok: true };
    },
    updateUser(uid, updates) {
      const u = users.find(x => x.id === Number(uid));
      if (u) Object.assign(u, updates);
      return { ok: true };
    },
    createUsers(list) {
      const created = (list || []).map(item => {
        const id = Math.max(100, ...users.map(u => u.id)) + 1;
        const row = { id, login: item.login, name: item.name, subject: item.subject || '', role: item.role || 'teacher', ranked: item.role === 'teacher' ? 1 : 0, active: 1, must_change: 1, preferences: {} };
        users.push(row);
        return { ...row, pw: 'Demo#2026' };
      });
      return { ok: true, created };
    },
    createAppeal(payload) {
      const id = Math.max(0, ...appeals.map(a => a.id)) + 1;
      appeals.unshift({ id, uid: currentUser.id, user_name: currentUser.name, user_subject: currentUser.subject, ...payload, status: 'new', escalated_to_director: false, resolution_note: '', created_at: nowIso(), updated_at: nowIso(), messages: [] });
      return { ok: true, id };
    },
    addAppealMessage(appealId, body) {
      const ap = appeals.find(a => a.id === Number(appealId));
      if (ap) {
        ap.messages.push({ id: Date.now(), appeal_id: ap.id, sender_uid: currentUser.id, sender_name: currentUser.name, sender_role: currentUser.role, body, created_at: nowIso() });
        ap.updated_at = nowIso();
      }
      return { ok: true };
    },
    updateAppealStatus(appealId, status, note, escalate) {
      const ap = appeals.find(a => a.id === Number(appealId));
      if (ap) {
        ap.status = status;
        ap.resolution_note = note || '';
        if (escalate) ap.escalated_to_director = true;
        ap.updated_at = nowIso();
      }
      return { ok: true };
    },
    upsertDevGoal(goal) {
      if (goal.id) {
        const g = devGoals.find(x => x.id === Number(goal.id));
        if (g) { Object.assign(g, goal); return { ok: true, id: g.id }; }
      }
      const id = Math.max(0, ...devGoals.map(g => g.id)) + 1;
      devGoals.unshift({ id, uid: currentUser.id, ...goal, status: goal.status || 'active', created_at: nowIso(), tasks: [] });
      return { ok: true, id };
    },
    deleteDevGoal(id) {
      const idx = devGoals.findIndex(x => x.id === Number(id));
      if (idx >= 0) devGoals.splice(idx, 1);
      return { ok: true };
    },
    upsertDevTask(task) {
      const g = devGoals.find(x => x.id === Number(task.goal_id)) || devGoals.find(x => x.tasks.some(t => t.id === Number(task.id)));
      if (!g) return { ok: true };
      if (task.id) {
        const t = g.tasks.find(x => x.id === Number(task.id));
        if (t) Object.assign(t, task);
        return { ok: true, id: task.id };
      }
      const id = Date.now();
      g.tasks.push({ id, goal_id: g.id, title: task.title, done: Boolean(task.done), due_date: task.due_date || null });
      return { ok: true, id };
    },
    deleteDevTask(id) {
      for (const g of devGoals) {
        const idx = g.tasks.findIndex(t => t.id === Number(id));
        if (idx >= 0) g.tasks.splice(idx, 1);
      }
      return { ok: true };
    },
    revertEntry(id, note) {
      const item = entries.find(e => e.id === Number(id));
      if (!item) throw new Error('Ariza topilmadi');
      item.status = 'pending';
      item.note = note || '';
      item.rev = currentUser.id;
      return { ok: true };
    },
    upsertAnnouncement(data) {
      if (data.id) {
        const idx = announcements.findIndex(a => a.id === Number(data.id));
        if (idx >= 0) {
          announcements[idx] = { ...announcements[idx], ...data, updated_at: nowIso() };
          return { ok: true, id: announcements[idx].id };
        }
      }
      const id = Math.max(0, ...announcements.map(a => a.id)) + 1;
      announcements.unshift({
        id,
        title: data.title,
        body: data.body || '',
        audience: data.audience || 'all',
        priority: data.priority || 'normal',
        status: data.status || 'draft',
        is_public: Boolean(data.is_public),
        publish_at: data.status === 'published' ? nowIso() : null,
        expires_at: data.expires_at || null,
        author_uid: currentUser.id,
        author_name: currentUser.name,
        created_at: nowIso()
      });
      return { ok: true, id };
    },
    deleteAnnouncement(id) {
      const idx = announcements.findIndex(a => a.id === Number(id));
      if (idx >= 0) announcements.splice(idx, 1);
      return { ok: true };
    }
  };
}

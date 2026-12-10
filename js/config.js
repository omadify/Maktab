// Core configuration, authoritative 26-AF decree scoring criteria, and pure utilities

export const CFG = {
  SUPABASE_URL: 'https://melqpmfjwqivylnmucwc.supabase.co',
  SUPABASE_KEY: 'sb_publishable_EGUiTu1TGcU1EnhZqKkptQ_Wk2jyQpt',
  STORAGE_BUCKET: 'proofs',
  MAX_PROOF_BYTES: 15 * 1024 * 1024
};

export const SEC = {
  A: ['Pedagoglar salohiyati', 50],
  B: ['O‘quvchilar yutuqlari', 30],
  C: ['Fan bo‘yicha faollik va rag‘bat', 50]
};

export const CERT_LEVELS = ['C', 'C+', 'B', 'B+', 'A', 'A+'];
export const INTL_CERT_LEVELS = ['B2', 'C1', 'C2'];
export const CEFR_CERT_LEVELS = ['B1', 'B2', 'C1'];
export const CERT_INDICATOR_IDS = new Set([3, 4, 15, 21]);

const TEACHER_CERT_TYPES = [
  ['Xalqaro sertifikat (B2)', 4],
  ['Xalqaro sertifikat (C1)', 5],
  ['Xalqaro sertifikat (C2)', 6],
  ['Ingliz tili (CEFR) — B1', 2],
  ['Ingliz tili (CEFR) — B2', 4],
  ['Ingliz tili (CEFR) — C1', 5],
  ['Milliy sertifikat (C)', 1],
  ['Milliy sertifikat (C+)', 2],
  ['Milliy sertifikat (B)', 3],
  ['Milliy sertifikat (B+)', 4],
  ['Milliy sertifikat (A)', 5],
  ['Milliy sertifikat (A+)', 6]
];

const STUDENT_CERT_TYPES_B = [
  ['Xalqaro sertifikat', 2],
  ['Ingliz tili (CEFR) — B1', 1],
  ['Ingliz tili (CEFR) — B2', 2],
  ['Ingliz tili (CEFR) — C1', 3],
  ['Milliy sertifikat (C)', 0.5],
  ['Milliy sertifikat (C+)', 1],
  ['Milliy sertifikat (B)', 1.5],
  ['Milliy sertifikat (B+)', 2],
  ['Milliy sertifikat (A)', 2.5],
  ['Milliy sertifikat (A+)', 3]
];

const STUDENT_CERT_TYPES_C = [
  ['Xalqaro sertifikat (o‘quvchi uchun)', 3],
  ['Ingliz tili (CEFR, o‘quvchi uchun) — B1', 1.5],
  ['Ingliz tili (CEFR, o‘quvchi uchun) — B2', 2.5],
  ['Ingliz tili (CEFR, o‘quvchi uchun) — C1', 4],
  ['Milliy sertifikat (o‘quvchi uchun) — C', 1],
  ['Milliy sertifikat (o‘quvchi uchun) — C+', 1.5],
  ['Milliy sertifikat (o‘quvchi uchun) — B', 2],
  ['Milliy sertifikat (o‘quvchi uchun) — B+', 2.5],
  ['Milliy sertifikat (o‘quvchi uchun) — A', 3],
  ['Milliy sertifikat (o‘quvchi uchun) — A+', 4]
];

const LEGACY_CERT_PTS = {
  3: { 'Xalqaro sertifikat': 5, 'Milliy sertifikat': 3 },
  4: { 'Xalqaro sertifikat': 5, 'Milliy sertifikat': 3 },
  15: { 'Milliy sertifikat': 1 },
  21: { 'Milliy sertifikat (o‘quvchi uchun)': 2 }
};

const _I = [
  [1, 'A', 'Ilmiy daraja', 10, ['N.Meliboyeva'], 'Diplom, ilmiy daraja guvohnomasi', [['DSc / professor', 10], ['PhD / dotsent', 8], ['TOP–1000 OTM diplomi', 6]]],
  [2, 'A', 'Malaka toifasi', 5, ['N.Meliboyeva'], 'Attestatsiya guvohnomasi', [['Oliy toifa', 5], ['Birinchi toifa', 4], ['Ikkinchi toifa', 3]]],
  [3, 'A', 'Mutaxassislik fanidan sertifikat', null, ['D.Rasulova'], 'IELTS, CEFR, SAT, TESOL, milliy sertifikat', TEACHER_CERT_TYPES],
  [4, 'A', 'Boshqa fandan sertifikat', null, ['D.Rasulova'], 'Sertifikat nusxasi', TEACHER_CERT_TYPES],
  [5, 'A', 'Malaka oshirish va stajirovka', 5, ['N.Meliboyeva'], 'Sertifikat, buyruq, QR-kodli hujjat', [['Stajirovka', 3], ['Malaka oshirish kursi', 2]]],
  [6, 'A', 'Pedagog tanlovlari', 5, ['D.Rasulova'], 'Diplom, buyruq', [['Xalqaro g‘olib', 5], ['Respublika g‘olibi', 4], ['Viloyat g‘olibi', 2], ['Pedagog sifatida ishtirok', 1]]],
  [7, 'A', 'Metodik va mualliflik ishlari', 10, ['D.Rasulova'], 'Qo‘llanma, maqola, videodars, fan kengashi qarori', [['Metodik qo‘llanma', 4], ['Ilmiy maqola', 2], ['Videodars', 2], ['Ommalashtirilgan tajriba', 2]]],
  [14, 'B', 'Olimpiada va tanlov g‘oliblari (o‘quvchi)', 10, ['D.Rasulova', 'S.Murodov'], 'Diplom, buyruq', [['Xalqaro g‘olib', 5], ['Respublika g‘olibi', 3], ['Viloyat g‘olibi', 2], ['Ishtirokchi', 1]]],
  [15, 'B', 'O‘quvchilar sertifikatlari', null, ['S.Murodov', 'D.Rasulova'], 'IELTS, CEFR, SAT, milliy sertifikat', STUDENT_CERT_TYPES_B],
  [16, 'B', 'STEAM, StartUp, ilmiy loyihalar', 10, ['S.Murodov', 'D.Rasulova'], 'Loyiha, patent, grant, diplom', [['Tanlov g‘olibi', 5], ['Loyiha ishtiroki', 2]]],
  [17, 'B', 'Ma’naviy-ma’rifiy va sport yutuqlari', 5, ['A.Karimjonov', 'S.Murodov'], 'Diplom, bayonnoma', [['G‘olib', 2], ['Sovrindor', 1], ['Ishtirokchi', 1]]],
  [18, 'C', 'O‘quvchilar o‘zlashtirishi (fan bo‘yicha)', 20, ['D.Rasulova'], 'Elektron jurnal, CHSB tahlili (sinf va chorak)', [['90% va yuqori (sinf/chorak)', 4], ['80–89% (sinf/chorak)', 3], ['70–79% (sinf/chorak)', 2]]],
  [19, 'C', 'Fan tanlovlarida ishtirok (o‘quvchi va pedagog)', 10, ['D.Rasulova'], 'Ishtirokchilar ro‘yxati, buyruq, sertifikat', [['Xalqaro tanlovda o‘quvchi ishtiroki', 2], ['Respublika tanlovida o‘quvchi ishtiroki', 1], ['Pedagogning o‘zi ishtiroki', 2]]],
  [20, 'C', 'Sport va ma’naviy-ma’rifiy tadbirlardagi ishtirok', 10, ['A.Karimjonov', 'S.Murodov'], 'Tadbirlar rejasi, bayonnoma, foto/video, buyruq', [['O‘quvchini tayyorlab qatnashtirish', 1], ['Pedagogning o‘zi ishtiroki', 1], ['Tashkilotchi / murabbiy', 2], ['Sovrinli o‘rin (o‘quvchi)', 3]]],
  [21, 'C', 'Sertifikat olgan o‘quvchilarni tayyorlagan ustoz', null, ['S.Murodov', 'D.Rasulova'], 'IELTS, CEFR, SAT, milliy sertifikat nusxasi', STUDENT_CERT_TYPES_C]
];

export const IND = _I.map(a => ({
  id: a[0],
  sec: a[1],
  name: a[2],
  max: a[3],
  resp: a[4],
  respStr: a[4].join(', '),
  doc: a[5],
  types: a[6].map(t => [t[0], t[1]])
}));

export const IMAP = Object.fromEntries(IND.map(i => [i.id, i]));

export const DISCIPLINE_RULES = [
  { id: 'kadrlar', name: 'Kadrlar bo‘limi', max: 20, mode: '±', active: true, note: 'Ijro intizomi (+ / -)' },
  { id: 'xibao', name: 'XIBAO‘', max: 20, mode: '±', active: true, note: 'Ijro intizomi (+ / -)' },
  { id: 'mmibdo', name: 'MMIBDO‘', max: 20, mode: '±', active: true, note: 'Ijro intizomi (+ / -)' },
  { id: 'oibdo', name: 'O‘IBDO‘', max: 20, mode: '±', active: true, note: 'Ijro intizomi (+ / -)' },
  { id: 'kutubxona', name: 'Kutubxona', max: 10, mode: '±', active: true, note: 'Ijro intizomi (+ / -)' },
  { id: 'sinf_rahbar', name: 'Sinf rahbarlik faoliyati', max: 10, mode: '±', active: true, note: 'Sinf rahbarlik faoliyati bo‘yicha qo‘shimcha/jarima' }
];

function cloneScoringPayload(sec, indList, disciplineList) {
  return {
    sec: {
      A: [String(sec.A?.[0] || 'Pedagoglar salohiyati'), Number(sec.A?.[1] ?? 50)],
      B: [String(sec.B?.[0] || 'O‘quvchilar yutuqlari'), Number(sec.B?.[1] ?? 30)],
      C: [String(sec.C?.[0] || 'Fan bo‘yicha faollik va rag‘bat'), Number(sec.C?.[1] ?? 50)]
    },
    indicators: (indList || []).map(i => ({
      id: Number(i.id),
      max: i.max == null || i.max === '' ? null : Number(i.max),
      types: (i.types || []).map(t => [String(t[0]), Number(t[1])])
    })),
    discipline: (disciplineList || []).map(d => ({
      id: String(d.id || d.name).toLowerCase().replace(/[^a-z0-9_]+/g, '_'),
      name: String(d.name || ''),
      max: Number(d.max ?? 0),
      mode: d.mode || '±',
      active: d.active !== false,
      note: String(d.note || '')
    }))
  };
}

export const DEFAULT_SCORING_CONFIG = cloneScoringPayload(SEC, IND, DISCIPLINE_RULES);

export function exportScoringConfig() {
  return cloneScoringPayload(SEC, IND, DISCIPLINE_RULES);
}

export function getTotalMaxPoints() {
  return Math.round((Number(SEC.A?.[1] || 0) + Number(SEC.B?.[1] || 0) + Number(SEC.C?.[1] || 0)) * 100) / 100;
}

export function applyScoringConfig(cfg) {
  if (!cfg || typeof cfg !== 'object') return exportScoringConfig();
  if (cfg.sec && typeof cfg.sec === 'object') {
    for (const k of ['A', 'B', 'C']) {
      if (Array.isArray(cfg.sec[k]) && cfg.sec[k].length >= 2) {
        const val = Number(cfg.sec[k][1]);
        SEC[k] = [String(cfg.sec[k][0] || SEC[k][0]), Number.isFinite(val) && val >= 0 ? val : SEC[k][1]];
      }
    }
  }
  if (Array.isArray(cfg.indicators)) {
    for (const patch of cfg.indicators) {
      const ind = IMAP[Number(patch?.id)];
      if (!ind) continue;
      if ('max' in patch) {
        if (patch.max === null || patch.max === '' || patch.max === undefined) {
          ind.max = null;
        } else {
          const m = Number(patch.max);
          if (Number.isFinite(m) && m >= 0) ind.max = m;
        }
      }
      if (Array.isArray(patch.types) && patch.types.length > 0) {
        const cleanTypes = [];
        for (const t of patch.types) {
          if (!Array.isArray(t) || t.length < 2) continue;
          const name = String(t[0] || '').trim();
          const pts = Number(t[1]);
          if (name && Number.isFinite(pts) && pts >= 0) {
            cleanTypes.push([name, Math.round(pts * 100) / 100]);
          }
        }
        if (cleanTypes.length > 0) ind.types = cleanTypes;
      }
    }
  }
  if (Array.isArray(cfg.discipline)) {
    const cleanDisc = cfg.discipline
      .filter(d => d && String(d.name || '').trim())
      .map((d, idx) => ({
        id: String(d.id || `disc_${idx + 1}`),
        name: String(d.name).trim(),
        max: Math.max(0, Number(d.max ?? 0) || 0),
        mode: d.mode || '±',
        active: d.active !== false,
        note: String(d.note || 'Ijro intizomi (+ / -)')
      }));
    if (cleanDisc.length > 0) {
      DISCIPLINE_RULES.splice(0, DISCIPLINE_RULES.length, ...cleanDisc);
    }
  }
  return exportScoringConfig();
}

export function resetScoringConfig() {
  return applyScoringConfig(DEFAULT_SCORING_CONFIG);
}

export function buildHandwrittenPresetConfig() {
  const base = cloneScoringPayload(DEFAULT_SCORING_CONFIG.sec, DEFAULT_SCORING_CONFIG.indicators.map(i => ({ ...i })), DEFAULT_SCORING_CONFIG.discipline);
  const byId = Object.fromEntries(base.indicators.map(i => [i.id, i]));

  // 1-bet: A2, A6, A7, B14, B16, B17, C18
  if (byId[2]) {
    byId[2].max = 5;
    byId[2].types = [['Oliy toifa', 5], ['Birinchi toifa', 3], ['Ikkinchi toifa', 1]];
  }
  if (byId[6]) {
    byId[6].max = 20;
    byId[6].types = [['Xalqaro g‘olib', 20], ['Respublika g‘olibi', 15], ['Viloyat g‘olibi', 10], ['Pedagog sifatida ishtirok', 3]];
  }
  if (byId[7]) {
    byId[7].max = 12;
    byId[7].types = byId[7].types.map(t => [t[0], 3]);
  }
  if (byId[14]) {
    byId[14].max = 25;
    byId[14].types = [['Xalqaro g‘olib (sovrinli o‘rin)', 25], ['Respublika g‘olibi (sovrinli o‘rin)', 20], ['Viloyat g‘olibi (sovrinli o‘rin)', 15], ['Ishtirokchi', 3]];
  }
  if (byId[16]) {
    byId[16].max = 20;
    byId[16].types = [['Tanlov g‘olibi', 20], ['Loyiha ishtiroki', 5]];
  }
  if (byId[17]) {
    byId[17].max = 15;
    byId[17].types = [['Fan g‘olibi', 15], ['Sovrindor', 10], ['Ishtirokchi', 2]];
  }
  if (byId[18]) {
    byId[18].max = 20;
    byId[18].types = [['90% va yuqori (sinf/chorak)', 10], ['80–89% (sinf/chorak)', 8], ['70–79% (sinf/chorak)', 5]];
  }
  // 2-bet: C19, C20
  if (byId[19]) {
    byId[19].max = 15;
    byId[19].types = [['Xalqaro tanlovda o‘quvchi ishtiroki', 15], ['Respublika tanlovida o‘quvchi ishtiroki', 10], ['Pedagogning o‘zi ishtiroki', 5]];
  }
  if (byId[20]) {
    byId[20].max = 10;
    byId[20].types = [['O‘quvchini tayyorlab qatnashtirish', 5], ['Pedagogning o‘zi ishtiroki', 5], ['Tashkilotchi / murabbiy', 5], ['Sovrinli o‘rin (o‘quvchi)', 10]];
  }

  base.sec = {
    A: ['Pedagoglar salohiyati', 60],
    B: ['O‘quvchilar yutuqlari', 60],
    C: ['Fan bo‘yicha faollik va rag‘bat', 50]
  };
  base.discipline = [
    { id: 'kadrlar', name: 'Kadrlar bo‘limi', max: 20, mode: '±', active: true, note: 'Ijro intizomi (+ / -)' },
    { id: 'xibao', name: 'XIBAO‘', max: 20, mode: '±', active: true, note: 'Ijro intizomi (+ / -)' },
    { id: 'mmibdo', name: 'MMIBDO‘', max: 20, mode: '±', active: true, note: 'Ijro intizomi (+ / -)' },
    { id: 'oibdo', name: 'O‘IBDO‘', max: 20, mode: '±', active: true, note: 'Ijro intizomi (+ / -)' },
    { id: 'kutubxona', name: 'Kutubxona', max: 10, mode: '±', active: true, note: 'Ijro intizomi (+ / -)' },
    { id: 'sinf_rahbar', name: 'Sinf rahbarlik faoliyati', max: 10, mode: '±', active: true, note: 'Sinf rahbarlik faoliyati bo‘yicha qo‘shimcha/jarima' }
  ];
  return base;
}

export const ROLE = {
  teacher: 'Pedagog',
  reviewer: 'Mas’ul baholovchi',
  it_admin: 'IT mutaxassis',
  director: 'Maktab direktori'
};

export function calcAuthoritativePts(indId, typeName, qty) {
  const ind = IMAP[Number(indId)];
  const q = Number(qty);
  if (!ind || !Number.isInteger(q) || q < 1 || q > 50) return null;
  const found = ind.types.find(t => t[0] === typeName);
  const unit = found ? found[1] : LEGACY_CERT_PTS[ind.id]?.[typeName];
  if (unit == null) return null;
  const raw = unit * q;
  return Math.round((ind.max != null ? Math.min(raw, ind.max) : raw) * 100) / 100;
}

export function calcScores(rows) {
  const ok = {};
  const wait = {};
  for (const r of rows) {
    if (IMAP[r.ind] && (r.status === 'approved' || r.status === 'pending')) {
      const bucket = r.status === 'approved' ? ok : wait;
      bucket[r.ind] = (bucket[r.ind] || 0) + Number(r.pts || 0);
    }
  }
  const by = {};
  const S = { A: 0, B: 0, C: 0 };
  for (const i of IND) {
    const rawOk = ok[i.id] || 0;
    const rawWait = wait[i.id] || 0;
    const o = Math.round((i.max != null ? Math.min(rawOk, i.max) : rawOk) * 100) / 100;
    const w = Math.round((i.max != null ? Math.min(rawWait, Math.max(0, i.max - o)) : rawWait) * 100) / 100;
    by[i.id] = { ok: o, wait: w };
    S[i.sec] += o;
  }
  const A = Math.round(S.A * 100) / 100;
  const B = Math.round(S.B * 100) / 100;
  const C = Math.round(S.C * 100) / 100;
  return { by, A, B, C, T: Math.round((A + B + C) * 100) / 100 };
}

export function filterEntriesByPeriod(entries, period = 'all') {
  if (!period || period === 'all') return entries;
  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth();
  return entries.filter(e => {
    if (!e.date || !/^\d{4}-\d{2}/.test(e.date)) return false;
    const [ey, em] = e.date.split('-').map(Number);
    if (period === 'this_month') return ey === y && em === m + 1;
    if (period === 'prev_month') {
      const pm = m === 0 ? 12 : m;
      const py = m === 0 ? y - 1 : y;
      return ey === py && em === pm;
    }
    if (period === 'quarter') {
      const d = new Date(e.date);
      const cut = new Date(y, m - 2, 1);
      return d >= cut;
    }
    if (period === 'this_year') return ey === y;
    return true;
  });
}

export function getRanking(users, entries, period = 'all') {
  const rankedUsers = (users || []).filter(u => u.active && u.ranked && u.role === 'teacher');
  const filteredEntries = filterEntriesByPeriod(entries || [], period);
  const byUid = {};
  for (const e of filteredEntries) {
    (byUid[e.uid] = byUid[e.uid] || []).push(e);
  }
  const res = rankedUsers.map(u => {
    const userRows = byUid[u.id] || [];
    const k = calcScores(userRows);
    const approvedCount = userRows.filter(e => e.status === 'approved').length;
    const pendingCount = userRows.filter(e => e.status === 'pending').length;
    return {
      id: u.id,
      name: u.name,
      subject: u.subject || '—',
      A: k.A,
      B: k.B,
      C: k.C,
      T: k.T,
      approvedCount,
      pendingCount
    };
  });
  res.sort((x, y) => y.T - x.T || y.A - x.A || x.name.localeCompare(y.name));
  res.forEach((x, i) => { x.rank = i + 1; });
  return res;
}

export const HOMEROOM_ONLY_INDICATORS = new Set([15]);

export function extractHomeroomClass(subjectField) {
  const raw = String(subjectField || '').trim();
  if (!raw) return '';
  if (raw.includes('|')) {
    const first = raw.split('|')[0].trim();
    if (/\b\d{1,2}\s*[-–]?\s*[A-Za-zА-Яа-яЎўҚқҒғҲҳ]\b/.test(first) || /\bsinf\b/i.test(first)) {
      return first;
    }
  }
  const m = raw.match(/\b(\d{1,2}\s*[-–]?\s*[A-Za-zА-Яа-яЎўҚқҒғҲҳ](?:\s*sinf)?)\b/i);
  return m ? m[1].trim() : '';
}

export function isHomeroomTeacher(user) {
  if (!user || user.role !== 'teacher') return false;
  return Boolean(extractHomeroomClass(user.subject));
}

export function isIndicatorAllowedForUser(indId, user) {
  if (!user || user.role !== 'teacher') return true;
  if (HOMEROOM_ONLY_INDICATORS.has(Number(indId)) && !isHomeroomTeacher(user)) return false;
  return true;
}

export function extractSubjectLabel(subjectField) {
  const raw = String(subjectField || '').trim();
  if (!raw) return 'Belgilanmagan';
  if (raw.includes('|')) {
    const parts = raw.split('|').map(s => s.trim()).filter(Boolean);
    return parts[parts.length - 1] || raw;
  }
  return raw;
}

export function makeLogin(name, existingLogins = null, users = []) {
  const tr = {
    sh: 'sh', ch: 'ch', yo: 'yo', yu: 'yu', ya: 'ya', ye: 'ye',
    "o'": 'o', "g'": 'g', 'o‘': 'o', 'g‘': 'g', 'o`': 'o', 'g`': 'g',
    'а': 'a', 'б': 'b', 'в': 'v', 'г': 'g', 'д': 'd', 'е': 'e', 'ё': 'yo', 'ж': 'j',
    'з': 'z', 'и': 'i', 'й': 'y', 'к': 'k', 'л': 'l', 'м': 'm', 'н': 'n', 'о': 'o',
    'п': 'p', 'р': 'r', 'с': 's', 'т': 't', 'у': 'u', 'ф': 'f', 'х': 'x', 'ҳ': 'h',
    'ц': 'ts', 'ч': 'ch', 'ш': 'sh', 'щ': 'sh', 'ъ': '', 'ы': 'i', 'ь': '', 'э': 'e',
    'ю': 'yu', 'я': 'ya', 'ў': 'o', 'ғ': 'g', 'қ': 'q'
  };
  let s = String(name || '').toLowerCase();
  for (const [k, v] of Object.entries(tr)) s = s.split(k).join(v);
  const words = s.match(/[a-z]+/g) || [];
  const base = words.length > 1
    ? `${words[0][0]}.${words[1]}`.slice(0, 18)
    : (words[0] || 'pedagog').slice(0, 15);
  let login = base;
  let idx = 2;
  const isTaken = l => (existingLogins ? existingLogins.has(l) : users.some(u => u.login === l));
  while (isTaken(login) && idx < 1000) {
    login = `${base}${idx++}`;
  }
  if (existingLogins) existingLogins.add(login);
  return login;
}

// Cryptographically secure temporary password generator (Web Crypto API)
export function tempPw() {
  const chars = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
  const buf = new Uint8Array(6);
  const cryptoObj = globalThis.crypto;
  if (!cryptoObj || !cryptoObj.getRandomValues) {
    throw new Error('Xavfsiz kriptografik generator mavjud emas');
  }
  cryptoObj.getRandomValues(buf);
  let p = 'Mktb#';
  for (let i = 0; i < buf.length; i++) {
    p += chars[buf[i] % chars.length];
  }
  return p;
}

export function getDeadlines() {
  const n = new Date();
  const t0 = new Date(n.getFullYear(), n.getMonth(), n.getDate());
  let d20 = new Date(n.getFullYear(), n.getMonth(), 20);
  if (d20 < t0) d20 = new Date(n.getFullYear(), n.getMonth() + 1, 20);
  let d25 = new Date(n.getFullYear(), n.getMonth(), 25);
  if (d25 < t0) d25 = new Date(n.getFullYear(), n.getMonth() + 1, 25);
  const n20 = Math.round((d20 - t0) / 864e5);
  const n25 = Math.round((d25 - t0) / 864e5);
  const monthsLong = ['yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun', 'iyul', 'avgust', 'sentabr', 'oktabr', 'noyabr', 'dekabr'];
  const fmt = d => `${d.getDate()}-${monthsLong[d.getMonth()]}`;
  return { d20Label: fmt(d20), d25Label: fmt(d25), n20, n25 };
}

export function detectClientMeta() {
  const ua = (typeof navigator !== 'undefined' && navigator.userAgent) ? navigator.userAgent : '';
  const device_type = /Mobile|Android|iPhone/i.test(ua)
    ? (/iPad|Tablet/i.test(ua) ? 'tablet' : 'mobile')
    : (/iPad|Tablet/i.test(ua) ? 'tablet' : 'desktop');
  let browser = 'Noma’lum';
  if (ua.includes('Edg/')) browser = 'Edge';
  else if (ua.includes('Chrome/')) browser = 'Chrome';
  else if (ua.includes('Firefox/')) browser = 'Firefox';
  else if (ua.includes('Safari/')) browser = 'Safari';
  let os = 'Noma’lum';
  if (ua.includes('Windows')) os = 'Windows';
  else if (ua.includes('Android')) os = 'Android';
  else if (ua.includes('iPhone') || ua.includes('iPad')) os = 'iOS';
  else if (ua.includes('Mac OS')) os = 'macOS';
  else if (ua.includes('Linux')) os = 'Linux';
  return { device_type, browser, os };
}

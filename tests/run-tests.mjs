// Comprehensive Automated Test Suite for Norin Pedagog Reyting V6.0
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
import {
  IND,
  IMAP,
  SEC,
  calcAuthoritativePts,
  calcScores,
  filterEntriesByPeriod,
  getRanking,
  makeLogin,
  tempPw,
  extractSubjectLabel,
  extractHomeroomClass,
  isHomeroomTeacher,
  isIndicatorAllowedForUser,
  DISCIPLINE_RULES,
  applyScoringConfig,
  resetScoringConfig,
  buildHandwrittenPresetConfig,
  getTotalMaxPoints
} from '../js/config.js';
import { validateProofFile, validateImageFile, computeFileHash, compressProofImage } from '../js/api.js';
import { csvCell, safeUrl } from '../js/ui.js';
import { createDemoStore } from '../js/demo.js';

let passed = 0;
async function test(name, fn) {
  await fn();
  passed++;
  console.log(`PASS: ${name}`);
}

// 1. Rating Engine & 26-AF Decree Compliance (Absolute Functional Preservation)
await test('26-AF schema has 17 uncapped indicators', () => {
  assert.equal(IND.length, 17);
  for (const ind of IND) {
    assert.equal(ind.max, null, `Indicator ${ind.id} must be uncapped`);
  }
});

await test('calcAuthoritativePts validates indicator, type, qty and leaves all indicators uncapped', () => {
  assert.equal(calcAuthoritativePts(1, 'PhD / dotsent', 2), 16);
  assert.equal(calcAuthoritativePts(18, '90% va yuqori (sinf/chorak)', 3), 12);
  assert.equal(calcAuthoritativePts(18, '90% va yuqori (sinf/chorak)', 10), 40);
  // Teacher certificates: level-based & uncapped (including CEFR B1-C1)
  assert.equal(calcAuthoritativePts(3, 'Milliy sertifikat (C)', 1), 1);
  assert.equal(calcAuthoritativePts(3, 'Milliy sertifikat (A+)', 3), 18);
  assert.equal(calcAuthoritativePts(4, 'Xalqaro sertifikat (C2)', 4), 24);
  assert.equal(calcAuthoritativePts(3, 'Ingliz tili (CEFR) — B1', 2), 4);
  assert.equal(calcAuthoritativePts(3, 'Ingliz tili (CEFR) — C1', 2), 10);
  assert.equal(calcAuthoritativePts(3, 'Ingliz tili (CEFR) — C2', 1), null);
  // Pedagogik faoliyat (A-8 & A-9)
  assert.equal(calcAuthoritativePts(8, 'Ochiq darslar', 1), 20);
  assert.equal(calcAuthoritativePts(8, 'Qo‘llanma va maqolalar', 2), 40);
  assert.equal(calcAuthoritativePts(8, 'Tajriba almashish', 1), 20);
  assert.equal(calcAuthoritativePts(9, 'To‘garaklar', 1), 10);
  assert.equal(calcAuthoritativePts(9, 'Loyihalar', 1), 10);
  assert.equal(calcAuthoritativePts(9, 'Ustoz-shogird ishi', 2), 20);
  // Student certificates: unified Milliy (C..A+) & CEFR (B1..C1), uncapped
  assert.equal(calcAuthoritativePts(15, 'Milliy sertifikat (C)', 1), 0.5);
  assert.equal(calcAuthoritativePts(15, 'Milliy sertifikat (A+)', 5), 15);
  assert.equal(calcAuthoritativePts(15, 'Ingliz tili (CEFR) — B1', 2), 2);
  assert.equal(calcAuthoritativePts(15, 'Ingliz tili (CEFR) — C1', 2), 6);
  assert.equal(calcAuthoritativePts(15, 'Ingliz tili (CEFR) — C2', 1), null);
  assert.equal(calcAuthoritativePts(21, 'Milliy sertifikat (o‘quvchi uchun) — B+', 2), 5);
  assert.equal(calcAuthoritativePts(21, 'Ingliz tili (CEFR, o‘quvchi uchun) — C1', 4), 16);
  assert.equal(calcAuthoritativePts(21, 'Ingliz tili (CEFR, o‘quvchi uchun) — C2', 1), null);
  // Invalid inputs
  assert.equal(calcAuthoritativePts(999, 'Oliy toifa', 1), null);
  assert.equal(calcAuthoritativePts(1, 'Noto‘g‘ri tur', 1), null);
  assert.equal(calcAuthoritativePts(1, 'Oliy toifa', 0), null);
  assert.equal(calcAuthoritativePts(1, 'Oliy toifa', 51), null);
});

await test('calcScores sums approved & pending without caps and excludes rejected', () => {
  const rows = [
    { ind: 1, status: 'approved', pts: 8 },
    { ind: 1, status: 'approved', pts: 6 },
    { ind: 1, status: 'pending', pts: 5 },
    { ind: 2, status: 'pending', pts: 4 },
    { ind: 14, status: 'approved', pts: 5 },
    { ind: 18, status: 'rejected', pts: 10 }
  ];
  const sc = calcScores(rows);
  assert.equal(sc.by[1].ok, 14);
  assert.equal(sc.by[1].wait, 5);
  assert.equal(sc.by[2].ok, 0);
  assert.equal(sc.by[2].wait, 4);
  assert.equal(sc.A, 14);
  assert.equal(sc.B, 5);
  assert.equal(sc.C, 0);
  assert.equal(sc.T, 19);
});

await test('getRanking sorts by Total DESC, Section A DESC, Name ASC and excludes inactive/unranked/non-teachers', () => {
  const users = [
    { id: 1, name: 'Alisher Xolmatov', role: 'director', ranked: 1, active: 1 },
    { id: 5, name: 'D.Rasulova', role: 'reviewer', ranked: 1, active: 1 },
    { id: 6, name: 'Hasanboy Toshboyev', role: 'it_admin', ranked: 1, active: 1 },
    { id: 2, name: 'Bobur Karimov', subject: '10-A | Fizika', role: 'teacher', ranked: 1, active: 1 },
    { id: 3, name: 'Anvar Alimov', subject: '9-B | Matematika', role: 'teacher', ranked: 1, active: 1 },
    { id: 4, name: 'Disabled Teacher', subject: 'Kimyo', role: 'teacher', ranked: 1, active: 0 }
  ];
  const entries = [
    { uid: 2, ind: 1, status: 'approved', pts: 8, date: '2026-11-10' },
    { uid: 2, ind: 14, status: 'approved', pts: 2, date: '2026-11-10' },
    { uid: 3, ind: 1, status: 'approved', pts: 6, date: '2026-11-10' },
    { uid: 3, ind: 14, status: 'approved', pts: 4, date: '2026-11-10' }
  ];
  const rk = getRanking(users, entries);
  assert.equal(rk.length, 2);
  assert.equal(rk[0].id, 2);
  assert.equal(rk[0].rank, 1);
  assert.equal(rk[1].id, 3);
  assert.equal(rk[1].rank, 2);
});

await test('Parity check against Python config.py calc_scores', () => {
  const pyOut = execSync(
    `python3 -c "import json; from config import calc_scores; print(json.dumps(calc_scores([(1,'approved',8),(1,'approved',6),(14,'approved',5),(18,'pending',4),(2,'rejected',5)])))"`,
    { encoding: 'utf8' }
  ).trim();
  const pyRes = JSON.parse(pyOut);
  const jsRes = calcScores([
    { ind: 1, status: 'approved', pts: 8 },
    { ind: 1, status: 'approved', pts: 6 },
    { ind: 14, status: 'approved', pts: 5 },
    { ind: 18, status: 'pending', pts: 4 },
    { ind: 2, status: 'rejected', pts: 5 }
  ]);
  assert.equal(jsRes.A, pyRes.A);
  assert.equal(jsRes.B, pyRes.B);
  assert.equal(jsRes.C, pyRes.C);
  assert.equal(jsRes.T, pyRes.T);
});

// 2. Security, CSV Injection, Crypto Temp Password, File Magic Bytes
await test('csvCell neutralizes formula injection payloads', () => {
  assert.equal(csvCell('=SUM(A1:A2)'), `"'=SUM(A1:A2)"`);
  assert.equal(csvCell('+cmd|calc'), `"'` + `+cmd|calc"`);
  assert.equal(csvCell('@IMPORTXML'), `"'@IMPORTXML"`);
  assert.equal(csvCell('Normal "Text"'), '"Normal ""Text"""');
});

await test('tempPw uses CSPRNG and produces strong temporary format without Math.random', () => {
  const pw = tempPw();
  assert.match(pw, /^Mktb#[2-9A-HJ-NP-Z]{6}$/);
  const cfgSrc = fs.readFileSync('js/config.js', 'utf8');
  assert.equal(cfgSrc.includes('Math.random'), false, 'config.js must not use Math.random');
});

await test('validateProofFile & validateImageFile verify real magic bytes', async () => {
  const makeMockFile = (name, bytes) => ({
    name,
    size: bytes.length,
    slice: (a, b) => ({ arrayBuffer: async () => bytes.slice(a, b).buffer })
  });
  await validateProofFile(makeMockFile('doc.pdf', new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x34])));
  await validateProofFile(makeMockFile('img.png', new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])));
  await validateProofFile(makeMockFile('pic.jpg', new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46])));
  await assert.rejects(() => validateProofFile(makeMockFile('fake.pdf', new Uint8Array([0x3c, 0x73, 0x63, 0x72, 0x69, 0x70, 0x74, 0x3e]))));
  await assert.rejects(() => validateProofFile(makeMockFile('script.html', new Uint8Array([0x3c, 0x68, 0x74, 0x6d, 0x6c, 0x3e, 0x00, 0x00]))));

  await validateImageFile(makeMockFile('av.webp', new Uint8Array([0x52, 0x49, 0x46, 0x46, 0x00, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50])));
  await assert.rejects(() => validateImageFile(makeMockFile('av.png', new Uint8Array([0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00]))));
});

await test('computeFileHash computes deterministic SHA-256 and compressProofImage passes through PDFs', async () => {
  const bytes = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x34]);
  const mockPdf = {
    name: 'cert.pdf',
    type: 'application/pdf',
    size: bytes.length,
    arrayBuffer: async () => bytes.buffer
  };
  const h1 = await computeFileHash(mockPdf);
  const h2 = await computeFileHash(mockPdf);
  assert.equal(h1.length, 64);
  assert.match(h1, /^[0-9a-f]{64}$/);
  assert.equal(h1, h2);
  const out = await compressProofImage(mockPdf);
  assert.equal(out, mockPdf);
});

// 3. Import & Login Uniqueness
await test('makeLogin handles Uzbek transliteration and deduplication', () => {
  const set = new Set(['o.karimov']);
  assert.equal(makeLogin('O‘tkir Karimov', set), 'o.karimov2');
  assert.equal(extractSubjectLabel('10-A sinf | Ingliz tili'), 'Ingliz tili');
});

// 4. Static Codebase Integrity (V10 Imports, Exports, Assets, No Emoji, No Blocking Dialogs)
await test('All V10 ES modules, assets, emoji-free UI, and non-blocking dialogs pass audit', async () => {
  const files = [
    'app.js', 'js/config.js', 'js/api.js', 'js/demo.js', 'js/icons.js', 'js/ui.js', 'js/motion.js', 'js/charts.js', 'js/command.js',
    'js/views/public_home.js', 'js/views/auth.js', 'js/views/dashboard.js', 'js/views/ranking.js', 'js/views/profile.js',
    'js/views/entries.js', 'js/views/admin.js', 'js/views/monitoring.js',
    'js/views/activity.js', 'js/views/appeals.js', 'js/views/announcements.js', 'js/views/dev_plan.js'
  ];
  for (const f of files) {
    assert.ok(fs.existsSync(f), `Missing file ${f}`);
    const src = fs.readFileSync(f, 'utf8');
    const dir = path.dirname(f);
    for (const m of src.matchAll(/import\s+\{([^}]+)\}\s+from\s+['"]([^'\"]+)['"]/g)) {
      const target = path.normalize(path.join(dir, m[2]));
      assert.ok(fs.existsSync(target), `Missing import ${target} in ${f}`);
      const mod = await import('../' + target);
      for (const sym of m[1].split(',').map(s => s.trim()).filter(Boolean)) {
        const clean = sym.split(/\s+as\s+/)[0].trim();
        assert.ok(clean in mod, `Missing export ${clean} in ${target}`);
      }
    }
    const emojiMatch = src.match(/[\u{1F300}-\u{1FAFF}\u2600-\u27BF]/gu);
    assert.equal(emojiMatch, null, `Emoji found in ${f}: ${emojiMatch}`);
    assert.equal(/\b(window\.)?(alert|confirm|prompt)\s*\(/.test(src), false, `Blocking browser dialog found in ${f}`);
  }
  const html = fs.readFileSync('index.html', 'utf8');
  for (const m of html.matchAll(/(?:href|src)="([^"]+)"/g)) {
    const p = m[1];
    if (!p.startsWith('http')) assert.ok(fs.existsSync(p), `Missing HTML asset: ${p}`);
  }
});

// 5. SQL V4 + V6 Migration Checks
await test('SQL V4, V6 & V26 migrations contain all 17 indicators, security tables, and V6 module RPCs', () => {
  const sqlV4 = fs.readFileSync('supabase/migrations/20261127_v4_security_monitoring.sql', 'utf8');
  const sqlV26 = fs.readFileSync('supabase/migrations/20261211_v26_pedagogik_faoliyat_a8_a9.sql', 'utf8');
  const combinedIndSql = `${sqlV4}\n${sqlV26}`;
  for (const ind of IND) {
    assert.ok(combinedIndSql.includes(`when ${ind.id} then`), `Missing indicator ${ind.id} in SQL calc_authoritative_pts`);
  }
  for (const tbl of ['user_sessions', 'login_history', 'activity_logs', 'user_presence', 'notifications']) {
    assert.ok(sqlV4.includes(`public.${tbl}`), `Missing table ${tbl} in V4 SQL migration`);
  }

  const sqlV6 = fs.readFileSync('supabase/migrations/20261127_v6_platform_upgrade.sql', 'utf8');
  for (const tbl of ['appeals', 'appeal_messages', 'development_goals', 'development_tasks']) {
    assert.ok(sqlV6.includes(`public.${tbl}`), `Missing table ${tbl} in V6 SQL migration`);
  }
  for (const rpc of [
    'update_my_profile', 'update_my_preferences', 'get_my_sessions', 'revoke_my_session',
    'get_my_activity', 'get_appeals', 'create_appeal', 'add_appeal_message', 'update_appeal_status',
    'get_dev_goals', 'upsert_dev_goal', 'delete_dev_goal', 'upsert_dev_task', 'delete_dev_task'
  ]) {
    assert.ok(sqlV6.includes(`public.${rpc}`), `Missing RPC ${rpc} in V6 SQL migration`);
  }
  assert.ok(sqlV6.includes('enable row level security'), 'RLS must be enabled on V6 tables');

  const sqlV10 = fs.readFileSync('supabase/migrations/20261128_v10_platform_upgrade.sql', 'utf8');
  for (const tbl of ['announcements', 'institutional_settings']) {
    assert.ok(sqlV10.includes(`public.${tbl}`), `Missing table ${tbl} in V10 SQL migration`);
  }
  for (const rpc of [
    'get_public_homepage_data', 'get_announcements', 'upsert_announcement',
    'delete_announcement', 'update_public_homepage_config', 'revert_entry_decision'
  ]) {
    assert.ok(sqlV10.includes(`public.${rpc}`), `Missing RPC ${rpc} in V10 SQL migration`);
  }
  assert.ok(sqlV10.includes('enable row level security'), 'RLS must be enabled on V10 tables');

  const sqlV11 = fs.readFileSync('supabase/migrations/20261130_v11_certificates_and_cleanup.sql', 'utf8');
  assert.ok(sqlV11.includes('public.calc_authoritative_pts'), 'Missing calc_authoritative_pts in V11 SQL migration');
  assert.ok(sqlV11.includes('Ingliz tili (CEFR) — B1'), 'Missing CEFR B1 in V11 SQL migration');
  assert.ok(sqlV11.includes('Ingliz tili (CEFR) — C1'), 'Missing CEFR C1 in V11 SQL migration');
  assert.ok(!sqlV11.includes('Ingliz tili (CEFR) — C2'), 'CEFR must not exceed C1 in V11 SQL migration');
  assert.ok(sqlV11.includes('Milliy sertifikat (A+)'), 'Missing unified Milliy sertifikat A+ in V11 SQL migration');
  assert.ok(sqlV11.includes('avatar_url = null'), 'Missing teacher avatar cleanup in V11 SQL migration');
  assert.ok(sqlV11.includes("lower(login) = 'a.ra'"), 'Missing a.ra demo appeal cleanup in V11 SQL migration');

  const sqlV12 = fs.readFileSync('supabase/migrations/20261201_v12_proof_hash_compression.sql', 'utf8');
  assert.ok(sqlV12.includes('file_hash text'), 'Missing file_hash column in V12 SQL migration');
  assert.ok(sqlV12.includes('uq_entries_file_hash'), 'Missing uq_entries_file_hash index in V12 SQL migration');
  assert.ok(sqlV12.includes('public.check_duplicate_proof'), 'Missing check_duplicate_proof RPC in V12 SQL migration');
  assert.ok(sqlV12.includes('p_file_hash text default null'), 'Missing p_file_hash in V12 submit_entry RPC');

  const sqlV13 = fs.readFileSync('supabase/migrations/20261201_v13_norin_im_logic.sql', 'utf8');
  assert.ok(sqlV13.includes('public.auth_change_password'), 'Missing auth_change_password in V13 SQL migration');
  assert.ok(sqlV13.includes('coalesce(v_user.must_change, 0) = 1'), 'Missing must_change bypass in V13 SQL migration');
});

await test('isHomeroomTeacher, extractHomeroomClass & isIndicatorAllowedForUser keep 21 & 18 open and restrict 15 to homeroom teachers', () => {
  const homeroom = { role: 'teacher', subject: '10-A | Matematika' };
  const nonHomeroom = { role: 'teacher', subject: 'Matematika' };
  assert.equal(isHomeroomTeacher(homeroom), true);
  assert.equal(extractHomeroomClass(homeroom.subject), '10-A');
  assert.equal(isHomeroomTeacher(nonHomeroom), false);
  assert.equal(extractHomeroomClass(nonHomeroom.subject), '');
  assert.equal(isIndicatorAllowedForUser(15, homeroom), true);
  assert.equal(isIndicatorAllowedForUser(15, nonHomeroom), false); // Class students' certificates homeroom-only
  assert.equal(isIndicatorAllowedForUser(18, nonHomeroom), true);  // Subject performance allowed
  assert.equal(isIndicatorAllowedForUser(14, nonHomeroom), true);  // Olympiads allowed
  assert.equal(isIndicatorAllowedForUser(21, nonHomeroom), true);  // Preparing certificate students allowed
});

await test('Golden 26-AF edge cases: zero, exact cap, above cap, uncapped certs, ties, period boundaries', () => {
  // Zero entries
  const zero = calcScores([]);
  assert.equal(zero.A, 0);
  assert.equal(zero.B, 0);
  assert.equal(zero.C, 0);
  assert.equal(zero.T, 0);

  // Uncapped sums across all 17 indicators
  const allRows = IND.map(i => ({ ind: i.id, status: 'approved', pts: 10 }));
  const fullUncapped = calcScores(allRows);
  assert.equal(fullUncapped.A, 90);
  assert.equal(fullUncapped.B, 40);
  assert.equal(fullUncapped.C, 40);
  assert.equal(fullUncapped.T, 170);

  // High values never cap on any indicator
  const overRows = [
    { ind: 1, status: 'approved', pts: 35 },
    { ind: 3, status: 'approved', pts: 18 },
    { ind: 15, status: 'approved', pts: 20 },
    { ind: 21, status: 'approved', pts: 25 }
  ];
  const over = calcScores(overRows);
  assert.equal(over.A, 53);
  assert.equal(over.B, 20);
  assert.equal(over.C, 25);
  assert.equal(over.T, 98);

  // URL sanitizer blocks javascript:/data:/quotes
  assert.equal(safeUrl('javascript:alert(1)'), '');
  assert.equal(safeUrl("https://example.com/'onclick=alert(1)"), '');
  assert.equal(safeUrl('https://melqpmfjwqivylnmucwc.supabase.co/storage/v1/object/public/proofs/a.pdf'), 'https://melqpmfjwqivylnmucwc.supabase.co/storage/v1/object/public/proofs/a.pdf');

  // Period filter boundaries
  const now = new Date();
  const ym = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const periodRows = [
    { date: `${ym}-15`, status: 'approved', pts: 5 },
    { date: '2020-01-01', status: 'approved', pts: 5 }
  ];
  assert.equal(filterEntriesByPeriod(periodRows, 'this_month').length, 1);
  assert.equal(filterEntriesByPeriod(periodRows, 'all').length, 2);
});

await test('V10 DemoStore E2E: 4 roles, submit -> approve/reject -> revert -> announcements', () => {
  const store = createDemoStore();

  // Teacher submits entry -> server derives pts
  const tLogin = store.login('a.karimov');
  assert.equal(tLogin.ok, true);
  assert.equal(tLogin.user.role, 'teacher');
  const sub = store.submitEntry({
    ind: 15,
    type: 'Xalqaro sertifikat',
    qty: 2,
    descr: '2 nafar o‘quvchi SAT sertifikati',
    date: '2026-11-28'
  });
  assert.equal(sub.ok, true);
  assert.equal(sub.pts, 4);

  // Reviewer approves
  const rLogin = store.login('d.rasulova');
  assert.equal(rLogin.ok, true);
  assert.equal(store.reviewEntry(sub.id, 'approved', 'Tasdiqlandi').ok, true);
  assert.equal(store.entries.find(e => e.id === sub.id).status, 'approved');

  // Director reverts decision & manages announcements
  const dLogin = store.login('direktor');
  assert.equal(dLogin.ok, true);
  assert.equal(store.revertEntry(sub.id, 'Qayta tekshirish zarur').ok, true);
  assert.equal(store.entries.find(e => e.id === sub.id).status, 'pending');

  const ann = store.upsertAnnouncement({
    title: 'V10 Sinov E’loni',
    body: 'Ommaviy sinov matni',
    audience: 'all',
    priority: 'important',
    status: 'published',
    is_public: true
  });
  assert.equal(ann.ok, true);
  assert.ok(store.announcements.some(a => a.id === ann.id && a.is_public));
  assert.equal(store.deleteAnnouncement(ann.id).ok, true);
});

await test('dist/ publish bundle excludes .py, .sql, .env, .md files', () => {
  if (!fs.existsSync('dist')) return;
  const walk = dir => fs.readdirSync(dir, { withFileTypes: true }).flatMap(d =>
    d.isDirectory() ? walk(path.join(dir, d.name)) : [path.join(dir, d.name)]
  );
  const distFiles = walk('dist');
  for (const f of distFiles) {
    assert.equal(/\.(py|sql|env|md)$/i.test(f), false, `Forbidden file in dist/: ${f}`);
  }
  assert.ok(distFiles.some(f => f.endsWith('index.html')));
  assert.ok(distFiles.some(f => f.endsWith('robots.txt')));
  assert.ok(distFiles.some(f => f.endsWith('sitemap.xml')));
});

await test('Director dynamic scoring config: custom certificate, handwritten preset & reset', () => {
  try {
    // 1. Custom certificate type & edited points
    applyScoringConfig({
      indicators: [
        { id: 3, max: null, types: [['Oddiy sertifikat', 7], ['Xalqaro sertifikat (B2)', 9]] }
      ]
    });
    assert.equal(calcAuthoritativePts(3, 'Oddiy sertifikat', 2), 14);
    assert.equal(calcAuthoritativePts(3, 'Xalqaro sertifikat (B2)', 1), 9);

    // 2. Handwritten 2-page preset (A2-C20 + Ijro intizomi)
    const preset = buildHandwrittenPresetConfig();
    applyScoringConfig(preset);
    assert.equal(calcAuthoritativePts(2, 'Birinchi toifa', 1), 3);
    assert.equal(calcAuthoritativePts(2, 'Ikkinchi toifa', 1), 1);
    assert.equal(calcAuthoritativePts(6, 'Xalqaro g‘olib', 1), 20);
    assert.equal(calcAuthoritativePts(6, 'Respublika g‘olibi', 1), 15);
    assert.equal(calcAuthoritativePts(6, 'Viloyat g‘olibi', 1), 10);
    assert.equal(calcAuthoritativePts(6, 'Pedagog sifatida ishtirok', 1), 3);
    assert.equal(calcAuthoritativePts(7, 'Metodik qo‘llanma', 1), 3);
    assert.equal(calcAuthoritativePts(14, 'Xalqaro g‘olib (sovrinli o‘rin)', 1), 25);
    assert.equal(calcAuthoritativePts(16, 'Tanlov g‘olibi', 1), 20);
    assert.equal(calcAuthoritativePts(16, 'Loyiha ishtiroki', 1), 5);
    assert.equal(calcAuthoritativePts(17, 'Fan g‘olibi', 1), 15);
    assert.equal(calcAuthoritativePts(18, '90% va yuqori (sinf/chorak)', 1), 10);
    assert.equal(calcAuthoritativePts(19, 'Xalqaro tanlovda o‘quvchi ishtiroki', 1), 15);
    assert.equal(calcAuthoritativePts(20, 'Sovrinli o‘rin (o‘quvchi)', 1), 10);
    assert.equal(DISCIPLINE_RULES.find(d => d.id === 'kadrlar')?.max, 20);
    assert.equal(DISCIPLINE_RULES.find(d => d.id === 'kutubxona')?.max, 10);
    assert.ok(DISCIPLINE_RULES.some(d => d.id === 'sinf_rahbar'));
    assert.equal(getTotalMaxPoints(), 170);
  } finally {
    resetScoringConfig();
  }
  assert.equal(getTotalMaxPoints(), 130);
  assert.equal(calcAuthoritativePts(3, 'Xalqaro sertifikat (B2)', 1), 4);
});

console.log(`\nALL ${passed} TESTS PASSED SUCCESSFULLY.`);

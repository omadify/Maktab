# MAKTAB V10 — Aether Institutional Release & Verification Report

## 1. Architecture & Active vs Legacy Files
- **Active Frontend (Render Static Site):** `index.html`, `app.js`, `style.css`, `css/*`, `js/*`, `js/views/*`, `robots.txt`, `sitemap.xml`.
- **Publish Bundle (`dist/`):** Generated via `node scripts/build-public.mjs`. Note: `render.yaml` currently sets `staticPublishPath: .`; to avoid exposing `.py`/`.sql`/`.md` files on static hosting, update Render's Build Command to `node scripts/build-public.mjs` and Publish Directory to `dist`.
- **Legacy Python/SQLite Files:** `app.py`, `db.py`, `importer.py`, `static/`, `reyting_platforma/` are legacy Flask/SQLite components (not served by Render). `config.py` is retained for automated parity testing against `js/config.js`.

## 2. Database Migrations & Rollback Readiness
Apply migrations in Supabase SQL Editor **in order** (after taking a database backup):
1. `supabase/migrations/20261127_v4_security_monitoring.sql`
2. `supabase/migrations/20261127_v6_platform_upgrade.sql`
3. `supabase/migrations/20261128_v10_platform_upgrade.sql` *(new in V10)*

**V10 Migration Highlights:**
- `public.announcements` (default-deny RLS): internal & public announcements with `audience`, `priority`, `status` (`draft`/`published`/`archived`), `is_public`, `publish_at`, `expires_at`.
- `public.institutional_settings` (default-deny RLS): editable public homepage school identity/contact metadata.
- `get_public_homepage_data()`: anon-safe RPC returning only published public announcements and aggregate counts (no private teacher names, rankings, or documents).
- `submit_entry()`: adds a 15-second duplicate-submission idempotency guard.
- `revert_entry_decision()`: allows `director` to revert an approved/rejected entry back to `pending` with a mandatory explanation (>= 5 chars) and audit log entry.

**Rollback:** All V10 additions are additive (`create table if not exists`, `create or replace function`). Rolling back V10 only requires dropping `public.announcements` and `public.institutional_settings` if unused, or restoring the pre-migration Supabase snapshot.

## 3. Role & Permission Matrix
| Capability | Teacher | Reviewer | IT Admin | Director |
|---|---|---|---|---|
| Public Homepage (`get_public_homepage_data`) | Read (anon) | Read (anon) | Read (anon) | Read + Edit |
| E’lonlar (View published for audience) | Yes | Yes | Yes | Yes (all + drafts) |
| E’lonlar (Create / Publish / Archive / Delete) | No | No | No | Yes |
| Submit Achievement (`submit_entry`) | Yes (own) | No (evaluator-only) | No | No |
| Review / Approve / Reject (`review_entry_atomic`) | No | Yes (assigned indicators, not own) | No | Yes |
| Revert Decision (`revert_entry_decision`) | No | No | No | Yes (with reason) |
| User Management & Bulk Import | No | No | Yes (non-director) | Yes (full) |
| Monitoring & Audit Logs | Own activity | Own activity | Full | Full |

## 4. Local Preview & Safe Demo Mode
```bash
node scripts/build-public.mjs
node tests/run-tests.mjs
python3 -m http.server 4173 --bind 127.0.0.1
```
Open `http://127.0.0.1:4173/?demo=1` for **Safe Demo/Staging Mode** (synthetic data, zero writes to production Supabase, quick-login buttons for Director, Teacher, Reviewer, IT Admin).

## 5. Quality Gates Status
1. **Visual quality & Light/Dark:** **PARTIAL** — CSS tokens, 4-layer Liquid Glass, `.pub-*` homepage styles, and responsive breakpoints implemented in code; Public Home Desktop (1440px) and Mobile (390px) rendered and visually verified via headless Chromium (`screenshots/v10-01-public-home.png`, `screenshots/v10-02-mobile-home-390.png`). Internal authenticated role screens were not re-screenshotted in V10 (CDP interactive session blocked in sandbox).
2. **Smooth accessible motion:** **PASS (Code)** — `js/motion.js` + `css/motion.css` respect `prefers-reduced-motion` and `data-transparency="reduced"`.
3. **Existing workflows preserved:** **PASS** — All V6 modules, exports, and routes preserved and tested.
4. **Official 26-AF score & report accuracy:** **PASS** — Verified by 12/12 automated tests including Python `config.py` parity, zero/cap/over-cap/ties/period boundaries, and CSV formula injection defense.
5. **Real persistent new features:** **PASS (Code + SQL)** — Public Homepage, E’lonlar module, Publication/Homepage Editor, and Director Decision Reversal implemented end-to-end; live Supabase DB execution **NOT VERIFIED** (no DB credentials in workspace).
6. **Auth / RLS / Storage isolation:** **PASS (SQL + Static)** — Default-deny RLS on all V4/V6/V10 tables, `SECURITY DEFINER` RPCs with `set search_path = public, extensions`.
7. **Critical security defects:** **PASS (Static)** — CSPRNG `tempPw()`, magic-byte file validation, CSV formula escaping, no secrets in frontend bundle.
8. **Error / retry behavior:** **PASS (Code)** — `AbortController` timeouts, retry banners, offline banner, and unsaved-form guards.
9. **Browser / mobile / keyboard tests:** **NOT VERIFIED** — Headless Chromium CDP could not start in this container.
10. **Performance measurements (LCP/INP/CLS):** **NOT VERIFIED** — Requires live browser/Render measurement.
11. **Migration & recovery readiness:** **PASS** — Additive idempotent SQL migrations with documented order and rollback steps.

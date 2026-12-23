# Grace Attendance — Church Attendance & Engagement System

A Next.js (App Router) application for tracking church attendance, newcomers, worker punctuality and follow-up, with device-bound QR check-in on Neon PostgreSQL + Prisma.

## Features implemented

- **Members** — search, filter, pagination, create/edit, soft deactivate, CSV import with template, engagement score display.
- **Programs & program types** — schedule services/events, per-program QR on/off switch, QR PNG download, configurable program-type rules (absence tracking, threshold, worker grace/cutoff, special events).
- **Device-locked QR check-in** — public `/checkin?program=<id>` page. First scan registers the visitor and binds the device; returning devices check in automatically. Device tokens are random 256-bit values stored only as SHA-256 hashes.
- **Serving-team self check-in** — on the same public QR page, workers tap "Serving today?" to pick their name from the serving roster or enter name + phone on first use. Stored separately in `ServingWorker` / `ServingAttendance` (never creates a Member or Visitor) with the worker timing rules and QR cutoff. Coordinators manage the roster under **Workers → Serving**.
- **Staff pairing links** — short-lived (15 min) HMAC-signed link (`/checkin/pair?token=…`) binds a member's phone to their member record (one active device per member unless revoked).
- **Manual attendance** — roster per program, mark present/absent, admin-only excused absences with reason. Manual worker check-ins after the QR cutoff are flagged `late`.
- **Absence engine** — cron marks missing active members `auto_absent`, counts consecutive misses on eligible program types (excused absences reset the streak), respects onboarding grace, and opens an `absence` follow-up at the threshold.
- **Visitors** — separate from the member absence engine. Register, log return visits, manual conversion to member (carries the paired device over and resolves welcome follow-ups).
- **Follow-ups** — queue with status, assignee and notes; notifications to the follow-up team.
- **Workers** — assignments per program, punctuality classification (early / on time / late / blocked), discipline ledger with fines, reactions, dedupe keys and coordinator notifications.
- **Automation (Vercel Cron)** — absence detection, worker punctuality, newcomer no-return, auto visitor conversion (feature-flagged), engagement scoring, celebrations, monthly report notification.
- **Reports** — monthly report page + CSV export (PDF is planned).
- **Settings** — editable policy thresholds, fines, engagement weights, etc. with audit logging.
- **RBAC** — Auth.js v5 credentials login with roles `admin`, `pastor`, `dept_head`, `usher`, `followup_team`, `worker_coordinator`, `member` and campus/department scoping.

## Business rules

| Rule | Behaviour |
| --- | --- |
| Absence trigger | Consecutive missed eligible programs (default **2** for Sunday Service; configurable per program type and in Settings). |
| Excused absence | Resets the streak; does not notify the member; only admins can mark/change one. |
| Onboarding grace | **14 days** by default; members inside grace do not accrue absences or get absence follow-ups. |
| Worker timing | Early ≤ start − 10 min; on time up to start + grace (default 10 min); late up to start + QR cutoff (default 20 min); blocked after cutoff. |
| Worker QR cutoff | QR self check-in is rejected after cutoff; an usher can mark manually, which is always flagged `late`. |
| Device binding | Each device token maps to exactly one member or visitor. `memberId` is never accepted from the client; the server resolves identity from the token. |
| QR active window | Members may self check-in whenever the program QR is active. A QR without `?program=` resolves only today's active programs. Program QRs stop working when the staff deactivates them or the program is cancelled. |
| Visitors vs members | Visitors are tracked separately and never enter the member absence engine. |
| Serving-team check-in | Workers check in with "Serving today?" on `/checkin?program=<id>`. Only a `ServingWorker` + `ServingAttendance` record is written (no Member, Visitor or follow-up). Timing uses the program type's worker grace/cutoff; QR check-in is rejected after the cutoff. |
| Auto conversion | Off by default (`auto_convert_visitors=false` / `AUTO_CONVERT_VISITORS=true`). When enabled, converts visitors older than `conversion_after_days` **and** with at least `conversion_after_visits` visits (`0` disables the visit-count requirement). Manual conversion is always available. |
| Newcomer no-return | Creates a follow-up if a visitor has not returned after `newcomer_followup_no_return_days` (default 14) and has at most one visit. |

## Getting started

### 1. Install dependencies

```bash
cd church-attendance
npm install
```

### 2. Configure environment

Copy `.env.example` to `.env` (or `.env.local`) and fill in:

- `DATABASE_URL` - pooled Neon connection string.
- `DIRECT_DATABASE_URL` - direct Neon connection string (required by `prisma/schema.prisma`; use the same value as `DATABASE_URL` for local Postgres).
- `AUTH_SECRET` - long random string (`openssl rand -base64 32`).
- `NEXT_PUBLIC_APP_URL` - public base URL used in QR codes and pairing links.
- `CRON_SECRET` - bearer secret for `/api/cron/*`.
- `SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD` - initial admin account for seeding.
- `AUTO_CONVERT_VISITORS` - keep `false` until visitor data is clean.
- `WHATSAPP_API_KEY` / `WHATSAPP_PHONE_NUMBER_ID` - optional, only for WhatsApp notifications.

`.env.example` is the authoritative list, including comments for every variable and reserved backup settings.

### 3. Database setup

```bash
npx prisma generate
npx prisma migrate deploy     # production / existing migration
# or during development: npm run db:migrate
npm run db:seed
```

The initial migration includes `CHECK` constraints enforcing that `Device` has exactly one of `memberId` / `visitorId` and `FollowUp` has exactly one of `memberId` / `visitorId`.

### 4. Run

```bash
npm run dev
```

Open `http://localhost:3000`:

- Staff sign in at `/login`.
- Members/visitors scan the program QR or open `/checkin`.
- Download the program QR from **Programs → View QR**.

### Useful scripts

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start development server |
| `npm run build` / `npm start` | Production build / start |
| `npm run typecheck` | TypeScript check |
| `npm run lint` | ESLint |
| `npm test` | Vitest unit tests |
| `npm run db:generate` | Regenerate Prisma client |
| `npm run db:migrate` | Create/apply dev migrations |
| `npm run db:deploy` | Apply migrations in production |
| `npm run db:seed` | Seed campus, departments, program types, settings and admin user |

## Cron jobs

`vercel.json` registers the schedules; every route also accepts `POST` for manual or external automation calls. All cron routes require:

```
Authorization: Bearer <CRON_SECRET>
```

| Route | Schedule (UTC) | Purpose |
| --- | --- | --- |
| `/api/cron/absence-detection` | Sun 23:00 | Mark `auto_absent`, detect streaks, open follow-ups |
| `/api/cron/worker-punctuality` | Sun 23:30 | Flag late/absent assigned workers, create fines |
| `/api/cron/newcomer-no-return` | Daily 02:00 | Follow-up for newcomers who haven't returned |
| `/api/cron/visitor-conversion` | Daily 02:15 | Auto-convert eligible visitors (feature-flagged) |
| `/api/cron/engagement-score` | Daily 02:30 | Recompute 90-day engagement scores |
| `/api/cron/celebrations` | Daily 06:00 | Generate upcoming birthday/work anniversaries + notify |
| `/api/cron/monthly-report` | 1st of month 06:00 | Notify admins/pastors that last month's report is ready |

Each run is recorded in `JobRun` with status and JSON summary. `absence-detection`, `worker-punctuality`, `newcomer-no-return` and `visitor-conversion` also accept `?programId=` (where applicable) for targeted manual runs.

## Architecture notes

- `src/app/(dashboard)/*` — authenticated staff pages; `src/app/checkin` — public check-in & pairing.
- `src/app/api/*` — route handlers with Zod validation and central error mapping (`src/lib/errors.ts`).
- `src/lib/authz.ts` — permission matrix, `requireApiUser` / `requirePageUser`, campus/department scoping.
- `src/lib/settings.ts` — typed settings defaults, validation schema and upsert helper.
- `src/lib/time.ts` — timezone-aware date keys, UTC date-only helpers and worker timing classification.
- `src/lib/attendance/*` — pure absence-streak logic + cron engine.
- `src/lib/scoring/*` — engagement scoring pure function + batch job.
- `src/lib/reports/monthly.ts` — monthly aggregation + CSV serialization.
- `src/lib/visitors/*` — visitor lifecycle jobs and member conversion.
- `src/lib/workers/run-worker-punctuality.ts` — worker discipline job.
- `prisma/schema.prisma` — data model.

## Still planned / not yet built

- Kiosk mode scanner using `html5-qrcode`, rotating QR codes (`qr_rotation_seconds`), QR PNG/PDF printable posters beyond the single QR modal.
- WhatsApp sender worker, notification retry/recovery, device recovery flow.
- CSV attendance import, household management UI, user management UI, audit log viewer.
- PDF monthly report export (`@react-pdf/renderer`), S3/R2 backups.
- Dedicated date fields for wedding/dedication/baptism anniversaries (only birthdays and work anniversaries are auto-generated today).
- DB integration tests and Neon deployment scripts.

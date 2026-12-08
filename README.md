# IHTCMS — Church Management System

A calm, responsive church operations workspace built from the attached **Church Management System Analysis & Design Brief**. The prototype focuses on the five MVP areas—members, attendance, programme, basic finance and sermons—with recommended visitor follow-up, announcements, reports, role previews and audit history.

## Start locally

```bash
npm install
npm run dev
```

Open `http://localhost:3000`. The app is optimized for desktop, tablet and mobile browsers.

```bash
npm run typecheck
npm run build
```

## What is included

- **Overview:** active membership, latest attendance, upcoming programme, recent sermons and role-limited finance summary.
- **Members:** searchable member register, filters, add/edit/archive, household links, member profiles and restricted pastoral-note workflow.
- **Attendance:** service history, headcount and individual check-in modes, service totals and CSV export.
- **Programme:** annual calendar/list views, ministry ownership, statuses and event descriptions.
- **Finance:** income/expense ledger, category and period summaries, member links and CSV export. It is intentionally not double-entry accounting.
- **Sermons:** searchable archive with preacher, scripture references, tags, summary and optional media URL.
- **Visitors:** guest intake, follow-up statuses and conversion to a member record.
- **Announcements:** internal noticeboard with draft/published/archived states; it does not send email or SMS.
- **Reports and Settings:** member/attendance/sermon summaries, export, role matrix, local audit trail and demo reset.

## Demo mode and data safety

This build is a **browser-only working prototype**. It uses fictional sample records and saves edits to `localStorage` on the current browser. The “Preview role” selector demonstrates the intended module boundaries; it is **not authentication or a security boundary**. Do not enter real member details, pastoral notes, visitor contact information or financial records in the demo.

A production Supabase/PostgreSQL model, row-level policies and migration are provided at `supabase/migrations/202612080001_initial_church_management.sql`. The migration is not applied to any connected database. The existing Supabase connection was left untouched. Read [the recommendations](docs/recommendations.md) before choosing a production database or importing real records.

## Documentation

- [User guide](docs/user-guide.md)
- [Architecture, models and implementation recommendations](docs/recommendations.md)
- [Deployment and production readiness](docs/deployment.md)

## Tech

Next.js App Router, React, TypeScript, hand-authored responsive CSS and a Supabase/PostgreSQL-ready data model. The live demo has no login, API or remote database yet; database/auth integration is a required go-live step.

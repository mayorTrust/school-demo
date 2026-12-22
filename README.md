# Crestview Academy: Secondary School Website & Learning Portal

A Nigerian secondary school (JSS 1–3 and SSS 1–3) website with student, teacher and admin portals:
attendance, online/CBT tests, assignments, results and PDF report cards (WAEC A1–F9 grading).

## Run locally
```
npm install
cp .env.example .env     # optional: edit school name, phone, address
npm run dev              # http://localhost:3000
```
Demo data (Nigerian names, subjects, calendar, students, teachers, parents, attendance, results, exams, admissions, inquiries, and finance/billing records) is created automatically on first run in development.

## Seed or reset test data
Collaborators can seed or refresh test data at any time:
```
npm run seed             # Idempotent: seeds missing demo data without wiping existing records
npm run seed:reset       # Fresh reset: clears all dev/local data and re-seeds from scratch (blocked in production)
```
Demo account password (for newly seeded accounts, or override with `DEMO_PASSWORD`): `Crestview@2026`
- Admin: `admin.demo@crestview.sch.ng`
- Teacher: `d.okafor@crestview.sch.ng`
- Parent (2 wards): `ngozi.nwosu@parent.crestview.sch.ng`
- Student: `amara.nwosu@student.crestview.sch.ng`

Run `node server/scripts/seed.js --help` for options. Both commands work with either `MONGODB_URI` or the local persistent store (`server/data/school_db.json`).

## Make it your own
- **School name, motto, address, phone, email:** `.env` (SCHOOL_*) or Admin portal > Settings.
- **Photos:** the images in `src/assets/images` are illustrations. Replace them with real photos of your
  school and update the paths in `src/utils/mediaAssets.js`.
- **Sample content to replace before launch:** testimonials (`HomePage.jsx`), news items and staff names
  (`server/scripts/seed.js`), leadership names (`AboutPage.jsx`), house names (`SchoolLifePage.jsx`).
- **Production:** set `NODE_ENV=production`, `MONGODB_URI`, `ADMIN_BOOTSTRAP_PASSCODE` and a `JWT_SECRET`.

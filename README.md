# Crestview Academy: Secondary School Website & Learning Portal

A Nigerian secondary school (JSS 1–3 and SSS 1–3) website with student, teacher and admin portals:
attendance, online/CBT tests, assignments, results and PDF report cards (WAEC A1–F9 grading).

## Run locally
```
npm install
cp .env.example .env     # optional: edit school name, phone, address
npm run dev              # http://localhost:3000
```
Demo data (Nigerian names, subjects, calendar) is created automatically on first run in development.
To re-create it after changing `server/scripts/seed.js`, delete the `server/data` folder and restart.

## Make it your own
- **School name, motto, address, phone, email:** `.env` (SCHOOL_*) or Admin portal > Settings.
- **Photos:** the images in `src/assets/images` are illustrations. Replace them with real photos of your
  school and update the paths in `src/utils/mediaAssets.js`.
- **Sample content to replace before launch:** testimonials (`HomePage.jsx`), news items and staff names
  (`server/scripts/seed.js`), leadership names (`AboutPage.jsx`), house names (`SchoolLifePage.jsx`).
- **Production:** set `NODE_ENV=production`, `MONGODB_URI`, `ADMIN_BOOTSTRAP_PASSCODE` and a `JWT_SECRET`.

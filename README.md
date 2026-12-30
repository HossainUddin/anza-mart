# ANZA MART

See [FIREBASE-SETUP.md](FIREBASE-SETUP.md) for setup (security rules, first admin, data import).

- Frontend: `index.html` + `script.js` (ES module) + `dist/output.css` (Tailwind, rebuild with `npm run build:css`).
- Backend: Firebase Auth + Cloud Firestore (project `anza-mart`). No API URL to configure.
- Theme: Settings → Theme Colours (colour picker + hex code, saved to Firestore).
- Deploy: static hosting (Vercel), output directory `./`.

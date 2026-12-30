# ANZA MART — Firebase setup

Project: **anza-mart** (Firestore `asia-south1`, Email/Password auth enabled).
The web config is already in `script.js`. There is no API URL to enter anywhere.

## 1. Publish the security rules (required)
Firebase console → **Firestore Database → Rules** → replace everything with the
contents of `firestore.rules` in this repo → **Publish**.
Until this is done, production mode denies the app's reads/writes.
The rules make purchase costs and profit (`productCosts`, `memoFinancials`)
admin-only, so staff never receive them.

## 2. Create the first admin (required, one time)
1. Firebase console → **Authentication → Users → Add user**: enter the admin
   email and a **new** password (do not reuse any old/default password).
2. Copy that user's **User UID**.
3. Firestore → **Data → Start collection** `users` → Document ID = the UID →
   fields: `name` (string), `email` (string, lowercase), `role` = `admin`,
   `status` = `active`, `createdAt` (string, e.g. `2026-12-31`).
4. Log in on the website with that email/password.

After that, add staff from the website's **Team** tab (admin only) — no console needed.

## 3. Import the old Google Sheet data (optional)
Export the sheet tabs to one JSON file and run the seed script
(instructions are at the top of `tools/seed-from-sheet.mjs`):

```bash
npm install --save-dev firebase-admin
GOOGLE_APPLICATION_CREDENTIALS=/path/outside/repo/service-account.json \
  node tools/seed-from-sheet.mjs export.json
```

Never commit the service-account key. Product/memo IDs from the sheet are kept.
Costs and profit are written to the admin-only collections automatically.

## 4. Day-to-day use
- **Theme:** Settings → Theme Colours. Pick a colour or type a hex code
  (e.g. `#2F7A6D`); it previews live. Tap **Save Theme** to keep it for everyone.
- **Add staff:** Team → Add Team Member (temporary password; they change it
  themselves from the top **Password** button, entering the previous password first).
- **Staff forgot password:** Team → **Reset Password** emails them a reset link.
  Admins cannot see or directly set another person's password.
- **Block a member:** Team → **Deactivate** (login stops working immediately).
- The last active admin cannot be demoted, deactivated or deleted.

## 5. After cutover
- Undeploy/disable the old Apps Script web app so the sheet is no longer a
  writable back door, and keep the sheet read-only as a backup.
- Make the GitHub repo private when ready; old default passwords in git history
  must be treated as compromised (the new Firebase passwords must be different).

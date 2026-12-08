# Name Rotation Wheel

A small shared web app using Firebase Realtime Database. Everyone opening the same URL sees the same current name and can advance the wheel.

## 1. Create the Firebase project

1. Open https://console.firebase.google.com/ and create a project.
2. Add a **Web app** from the project overview (`</>` icon).
3. Copy the Firebase configuration values. The project configuration you supplied has already been added to `src/firebase.js`; you still need to add the Realtime Database URL.
4. Go to **Build → Realtime Database** and create a database. Choose a nearby region, such as Singapore, if offered.
5. Go to **Build → Authentication → Sign-in method** and enable **Anonymous**.
6. In **Realtime Database → Rules**, replace the rules with the contents of `database.rules.json` and publish.

The rules require an authenticated user. The app signs visitors in anonymously, so no user account or password is needed. Anyone who has the shared app link can read and change that room, including its names. Do not use this setup for private or sensitive information.

## 2. Add your Firebase configuration

Open `src/firebase.js` and replace:
- `PASTE_API_KEY_HERE`
- `PASTE_PROJECT_ID_HERE`
- `PASTE_DATABASE_URL_HERE`
- `PASTE_APP_ID_HERE`

Use the exact values shown in Firebase Console → Project settings → General → Your apps. The `databaseURL` is shown in Realtime Database.

## 3. Run it locally

Install Node.js (LTS), then in this folder run:

```bash
npm install
npm run dev
```

Open the local URL printed by Vite. The first visit creates the `main` room with Matt, Richard, Kieran and Dylan.

## 4. Publish it

1. Push this folder to a GitHub repository.
2. Sign in to https://vercel.com/ and import that repository.
3. Keep the default Vite settings and deploy.
4. Vercel will provide a URL. Share that URL with the group.

All users opening the same URL (including the same `?room=main` query string) share the same wheel. You can create another wheel by changing the room query, for example `?room=work`.

## Free-plan notes

Firebase Realtime Database's Spark plan currently includes 1 GB stored data and 10 GB/month downloaded data. The Spark plan's simultaneous connection limit is 100. This app should use very little database space or traffic for a small group.

Vercel Hobby is free for personal, non-commercial projects. Check current provider terms and quotas before publishing. Do not upgrade Firebase to Blaze or Vercel to Pro if you want to keep this at $0.

## Important security note

This is a convenience tool, not a private access-control system. Anonymous authentication proves that a visitor is using the app, not that they are one of the intended people. Anyone with the link can operate the wheel and edit the names. Keep the link within your group. For stronger access control, add named sign-in and room membership rules.

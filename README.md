# ClearList — Personal To-Do List Web App

ClearList is a responsive, full-stack To-Do List web application with user accounts, private user-scoped lists, real-time item persistence, and strict Firestore Security Rules.

## What Was Built

- **Authentication & Route Protection**
  - Email and password registration (`/signup`) and sign-in (`/login`), inline password reset (`sendPasswordResetEmail`), and social sign-in with Google and GitHub (`signInWithPopup`).
  - Persistent sessions across browser refreshes via Firebase Auth (`browserLocalPersistence`) and explicit sign-out.
  - Protected application routes (`/` and `/lists/:listId`) that redirect signed-out visitors to `/login`.
  - Clear inline validation and authentication error messages for empty fields, malformed emails, short passwords, wrong credentials, and duplicate accounts.
- **List Management**
  - Create named to-do lists.
  - Rename existing lists inline.
  - Delete lists with an explicit confirmation modal (and batch cleanup of child items).
  - Real-time list sidebar showing each list's open item count.
- **Item Management**
  - Add tasks with optional calendar due dates (`YYYY-MM-DD`).
  - Dynamic local-date overdue and due-today highlights paired with warning/calendar icons.
  - Reorder open tasks by drag-and-drop or accessible keyboard controls (`Alt+Up` / `Alt+Down` or Up/Down buttons), with sequential position persisted in Firestore.
  - Filter tasks by **All**, **Open**, and **Done** with live counts and chunked **"Clear completed"** batch deletion.
  - Edit task text and due date inline.
  - Mark tasks as done and undo completion, with completed tasks visually struck through and separated below open tasks.
  - Delete individual tasks and keep per-list open counts synchronized.
- **Accessibility, Theme & CI**
  - Light and Dark mode (`@custom-variant dark`) synced with OS preference and persisted across sessions.
  - Skip-to-content link, modal/drawer focus trapping and focus restoration, arrow-key tab navigation, and `aria-live="polite"` announcements.
  - GitHub Actions CI workflow running TypeScript check, Firestore rules ESLint audit, unit/rules tests, and production build on every push and pull request.
- **Security & Data Ownership**
  - User-scoped Firestore hierarchy: `users/{uid}/lists/{listId}/items/{itemId}`.
  - Every query and write derives ownership from `auth.currentUser.uid` (never from URL parameters or browser input).
  - Restrictive `firestore.rules` enforcing `request.auth.uid == userId`, strict field allowlists, immutable `ownerId`/`listId`/`createdAt` fields, server timestamps (`request.time`), and parent-list ownership verification.

## Stack & Hosting

- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS v4, React Router, Lucide Icons
- **Auth & Database:** Firebase Authentication (Email/Password, Password Reset, optional Google Sign-In) & Cloud Firestore (client SDK with Firestore Security Rules)
- **Server & Hosting:** Express (`server.ts`) configured for **Render** (`render.yaml`, `.node-version`), with an optional `Dockerfile` for **Google Cloud Run** (no live public Render URL is active until deployed from GitHub)

## Local Setup Instructions

### 1. Prerequisites

- Node.js 24 LTS (`.node-version` pins `24` for CI/Render; Node `>=22.18.0` also works locally)
- A Firebase project with **Cloud Firestore** and **Firebase Authentication** enabled

### 2. Enable Email/Password Sign-In in Firebase Console

1. Open the [Firebase Console](https://console.firebase.google.com/) and select your project (`steadfast-glider-x07pf` or your own project).
2. Navigate to **Authentication → Sign-in method**.
3. Click **Email/Password**, toggle **Enable** on, and click **Save**.

### 3. Install & Run Locally

```bash
npm install
npm run dev
```

The app runs on `http://localhost:3000`.

### 4. Run Tests, Type-Check & Lint

```bash
# Run workflow, validation, and security-rules tests
npm test

# TypeScript check
npm run lint

# Lint Firestore security rules
npx eslint firestore.rules

# Production build
npm run build
```

## Deployment to Render

1. **Ensure Firestore Security Rules and Email/Password Auth are configured** in your Firebase project (`firebase deploy --only firestore:rules` if using Firebase CLI).
2. **Push this repository to GitHub.**
3. **Deploy on Render** (choose either option):
   - **Option A — Blueprint (`render.yaml`):** In the [Render Dashboard](https://dashboard.render.com/), click **New + → Blueprint**, connect your GitHub repository, and apply `render.yaml`.
   - **Option B — Manual Web Service:** Click **New + → Web Service**, connect your GitHub repository, and configure:
     - **Runtime:** `Node` (`.node-version` pins Node 24) or `Docker` (`Dockerfile` uses `node:24-slim`)
     - **Build Command:** `npm install --include=dev && npm run build`
     - **Start Command:** `npm start`
     - **Health Check Path:** `/api/health`
     - **Environment Variable:** `NODE_ENV=production`
4. **Authorize your Render domain in Firebase:** In Firebase Console → **Authentication → Settings → Authorized domains**, add `<your-service>.onrender.com`.

## Alternative: Deployment to Google Cloud Run

1. Deploy Firestore Security Rules:
   ```bash
   firebase deploy --only firestore:rules
   ```
2. Build and deploy the containerized app to Google Cloud Run:
   ```bash
   gcloud run deploy clearlist \
     --source . \
     --region europe-west2 \
     --allow-unauthenticated
   ```
   Cloud Run injects `PORT` (default `8080` in the `Dockerfile`) and serves all traffic over HTTPS. Make sure your Cloud Run domain is added to **Firebase Console → Authentication → Settings → Authorized domains**.

## Known Issues & Notes

- **Email/Password Provider Requirement:** Provisioning Firebase via AI Studio configures Firestore and project credentials, while the **Email/Password** sign-in method must be enabled in the Firebase Console (`Authentication → Sign-in method → Email/Password`) before new accounts can register or sign in.
- **Render Free Tier Cold Starts:** If hosted on Render's `free` plan, the web service spins down after 15 minutes of inactivity and may take ~30–50 seconds to respond on the first request after idle periods.
- **Public Firebase Web Config:** `firebase-applet-config.json` contains Firebase Web SDK client identifiers (not private server secrets). Security is enforced by Firebase Authentication tokens and `firestore.rules`.

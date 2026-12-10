# ClearList — Personal To-Do List Web App

ClearList is a responsive, full-stack to-do list web application. Users can create an account, manage private task lists, organize tasks with due dates and categories, and access their data across devices through Firebase Authentication and Cloud Firestore.

## Live Application

ClearList is deployed on Render and is publicly accessible over HTTPS.

- **Live URL:** https://clearlist-todo-app.onrender.com
- **Hosting provider:** Render
- **Service:** `clearlist-todo-app`
- **Runtime:** Docker with Node.js 24
- **Deployment repository:** [Olalekanthetech1/clearlist-todo-app](https://github.com/Olalekanthetech1/clearlist-todo-app)
- **Deployment branch:** `main`
- **Automatic deployments:** Enabled for new commits pushed to `main`

## Features

### Authentication and Route Protection

- Register and sign in with email and password.
- Sign in with Google or GitHub.
- Request a password reset email.
- Maintain an authenticated session across browser refreshes using Firebase Auth persistence.
- Sign out explicitly.
- Protect the application routes (`/` and `/lists/:listId`) and redirect signed-out visitors to the sign-in page.
- Display validation and authentication errors for empty fields, malformed email addresses, short passwords, incorrect credentials, and duplicate email registrations.

> Google and GitHub sign-in require their respective providers to be enabled and configured in the Firebase Authentication console.

### List Management

- Create named to-do lists with an optional description (up to 500 characters).
- Display each list description beneath its title and edit the name and description together.
- Rename lists inline.
- Delete lists with an explicit confirmation dialog and cleanup of their child items.
- View lists in a sidebar with real-time open-task counts.

### Task Management

- Add, edit, complete, reopen, and delete tasks.
- Assign optional due dates using the `YYYY-MM-DD` format.
- View overdue and due-today indicators based on the user's local date.
- Assign one of six categories: **General**, **Work**, **Personal**, **Shopping**, **Finance**, or **Health**.
- Reorder open tasks using drag-and-drop or keyboard controls (`Alt+Up` / `Alt+Down`, or the on-screen move controls).
- Filter tasks by **All**, **Open**, and **Done**, with counts.
- Clear completed tasks using chunked Firestore batch deletion.
- Visually distinguish completed tasks from open tasks.

### Accessibility and Appearance

- Light and dark themes.
- Use the operating system's color preference when no saved theme preference exists; save the user's explicit theme choice.
- Skip-to-content links.
- Focus trapping and focus restoration in dialogs and the mobile navigation drawer.
- Keyboard navigation for task filters and authentication tabs.
- `aria-live="polite"` announcements for relevant interface updates.
- Text and icon indicators for due-date status, rather than relying on colour alone.

### Data Ownership and Security

- Store each user's data under the user-scoped Firestore hierarchy:
  `users/{uid}/lists/{listId}/items/{itemId}`.
- Derive data paths from the authenticated Firebase user's UID.
- Apply Firestore Security Rules that restrict list and item access to the matching authenticated owner.
- Validate allowed document fields and value bounds, including optional list descriptions.
- Protect ownership and relationship fields such as `ownerId`, `listId`, and `createdAt` from client-side modification.
- Require server timestamps for creation and update timestamp fields.

## Technology Stack

- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS v4, React Router, and Lucide Icons.
- **Authentication:** Firebase Authentication (Email/Password, Google, and GitHub providers).
- **Database:** Cloud Firestore with client SDK access controlled by Firestore Security Rules.
- **Security testing:** Firebase Local Emulator Suite and `@firebase/rules-unit-testing`.
- **Application server:** Express, serving the production frontend and exposing a health endpoint at `/api/health`.
- **Hosting:** Render Web Service using the repository's `Dockerfile` and Node.js 24.

## Local Development

### Prerequisites

- Node.js 24 (the repository's `.node-version` file specifies version `24`).
- npm.
- Java 21 or later for the Firestore Emulator security tests.
- A Firebase project with Cloud Firestore and Firebase Authentication enabled.
- The required sign-in providers enabled in Firebase Authentication.

### 1. Clone the repository

```bash
git clone https://github.com/Olalekanthetech1/clearlist-todo-app.git
cd clearlist-todo-app
```

### 2. Configure Firebase

The repository includes `firebase-applet-config.json` for the configured Firebase Web app. For a different Firebase project, replace the client configuration with that project's Web app configuration and Firestore database ID.

In the Firebase Console:

1. Enable **Authentication** and **Cloud Firestore**.
2. Under **Authentication → Sign-in method**, enable **Email/Password**.
3. Enable Google and GitHub sign-in if you intend to use those options. Complete the provider-specific configuration required by Firebase.
4. Under **Authentication → Settings → Authorized domains**, add your local development host and the deployed Render domain:
   `clearlist-todo-app.onrender.com`.

The Firebase Web SDK configuration is included in the client application. It is not a server credential; access to user data must remain protected by Firestore Security Rules. Never commit Firebase Admin SDK private keys or other server-side secrets.

### 3. Install dependencies and run locally

```bash
npm install
npm run dev
```

The development server is available at [http://localhost:3000](http://localhost:3000).

For emulator-based security tests, install Java 21 or later. The tests do not require a production Firebase credential.

### 4. Run checks

```bash
# Application unit tests and rules-source smoke tests
npm test

# Real Firestore Security Rules tests in a local emulator
npm run test:firestore

# TypeScript type-check
npm run lint

# Lint Firestore Security Rules
npx eslint firestore.rules

# Create the production frontend bundle
npm run build
```

## Deployment on Render

The current production service is configured as a Docker-based Render Web Service.

To reproduce the deployment:

1. Push the project to a GitHub repository.
2. In the Render Dashboard, create a **New → Web Service** and connect the repository.
3. Select the `main` branch.
4. Select **Docker** as the runtime.
5. Set the Dockerfile path to `./Dockerfile` and the Docker context to the repository root (`.`).
6. Choose the required Render plan and create the service.
7. In Firebase Authentication → Settings → Authorized domains, add the Render hostname for the service.
8. Confirm that the service is available over HTTPS.

The Dockerfile builds the Vite application and runs the Express server. Render provides the service's `PORT` environment variable; the server listens on that port.

The application exposes **GET `/api/health`** for health checks. Configure the Render service's Health Check Path as `/api/health` in the service settings. The repository's `render.yaml` also declares this path for a future Blueprint-managed configuration.

The existing production service is connected to `main` with automatic deployment enabled. New commits pushed to that branch trigger Render deployments.

## Alternative Deployment: Google Cloud Run

The repository also includes a Dockerfile that can be used for Google Cloud Run.

1. Configure Firebase Authentication and Cloud Firestore.
2. Deploy the Firestore Security Rules for the Firebase project.
3. From the repository root, build and deploy the application:

```bash
gcloud run deploy clearlist \
  --source . \
  --region europe-west2 \
  --allow-unauthenticated
```

4. Add the Cloud Run hostname to Firebase Authentication → Settings → Authorized domains.

Cloud Run provides the `PORT` environment variable. The Express server uses it to listen for requests.

## Continuous Integration

GitHub Actions runs the workflow in `.github/workflows/ci.yml` on pushes and pull requests. It installs dependencies, sets up Node.js 24 and Java 21, runs the TypeScript check, lints the Firestore rules, executes the Firestore Emulator authorization tests, runs application unit and rules-source smoke tests, and builds the production bundle.

See the [GitHub Actions runs](https://github.com/Olalekanthetech1/clearlist-todo-app/actions) for workflow results.

## Firestore Security Test Coverage

The repository includes two complementary levels of tests:

- `firestore.rules.test.ts` performs quick source-level smoke checks for the default-deny rule, ownership checks, field allowlists, and the task-edit allowlist.
- `firestore.rules.emulator.test.ts` exercises the actual rules in the Firestore Emulator. It checks signed-out read denial; owner read access; cross-user read, query, update, and delete denial; valid list and task creation; combined text/due-date/category updates; completion and reordering updates; and rejection of ownership, parent-list, creation-time, and unexpected-field changes.

Run the emulator tests with `npm run test:firestore`. The first run downloads the Firestore Emulator if it is not already cached. These tests use the isolated `demo-clearlist-rules` project ID and do not read or write production data. Java 21 or later is required. The rules file is configured for both the default Firestore database and the application's named database. These tests validate the rules in the local emulator; they are not a full independent penetration test or verification of every possible production configuration.

## Notes

- **Firebase provider configuration:** Email/Password, Google, and GitHub sign-in must be configured in Firebase Authentication for the corresponding sign-in methods to work.
- **Render free plan:** A free web service may spin down after inactivity and have a cold-start delay on its next request.
- **Firebase client configuration:** `firebase-applet-config.json` contains Web SDK client configuration, not a Firebase Admin SDK private key. Firestore Security Rules, not secrecy of the client configuration, must enforce data access.

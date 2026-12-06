# User Lifecycle Orchestrator (ULO)

Enterprise Identity and Access Management (IAM) platform that automates and governs the full identity lifecycle:
**Onboarding → Role Assignment → Access Management → Role Modification → Security Monitoring → Offboarding**.

All dashboard metrics, security events, alerts, audit logs, and reports are computed strictly from real MySQL database records.

---

## Architecture & Tech Stack
- **Three-Tier Architecture**: React SPA → Express REST API → MySQL (`user_lifecycle_orchestrator`). The frontend never communicates with the database directly.
- **Frontend**: React 18, Tailwind CSS, React Router v7, Axios, Recharts (`frontend/`).
- **Backend**: Node.js, Express, JWT (`jsonwebtoken`), `bcryptjs`, Zod, Helmet, `express-rate-limit`, CORS, `mysql2` (parameterized queries only), `node-cron` (`backend/`).
- **Database**: MySQL 8.0+ (`database/`).
- **Testing & Linting**: Jest + Supertest (backend), Vitest + React Testing Library (frontend), ESLint.

---

## Local Setup

### 1. Prerequisites
- Node.js 20+ (verified on v22.21.0)
- npm 10+
- MySQL 8.0+ running locally or accessible over TCP

### 2. Install Dependencies
```bash
npm run install:all
```

### 3. Configure Environment Variables
Copy `.env.example` to `.env` in the repository root and replace all `CHANGE_ME_*` placeholders:
```bash
cp .env.example .env
```

Key configuration variables:
- **Database accounts**:
  - `DB_ADMIN_USER` / `DB_ADMIN_PASSWORD`: Privileged MySQL account used **only** by `npm run db:setup` to create tables, triggers, seed roles/permissions, and provision the runtime user.
  - `DB_USER` / `DB_PASSWORD`: Restricted runtime MySQL account (`ulo_app`) used by the API server; granted `SELECT, INSERT` only on `audit_logs` (no `UPDATE` or `DELETE`).
- **Auth & Lockout**:
  - `JWT_SECRET` (min 32 characters in production), `JWT_EXPIRES_IN=1h`, `BCRYPT_ROUNDS=12`
  - `PASSWORD_MIN_LENGTH=12`, `MAX_FAILED_LOGINS=5`, `LOCKOUT_DURATION_MINUTES=15`
- **Security Monitoring & Scheduled Job**:
  - `FAILED_LOGIN_ALERT_WINDOW_MINUTES=10`, `KNOWN_IP_HISTORY_COUNT=5`
  - `DORMANT_ACCOUNT_DAYS=60`, `DORMANT_JOB_CRON=0 * * * *`, `ENABLE_SCHEDULED_JOBS=true`
- **Initial Super Admin Bootstrap**:
  - `BOOTSTRAP_ADMIN_NAME`, `BOOTSTRAP_ADMIN_EMAIL`, `BOOTSTRAP_ADMIN_PASSWORD`

### 4. Provision Database & Bootstrap Super Admin
```bash
# Creates schema, triggers, least-privilege app user, and seeds roles/permissions (no users/passwords in SQL)
npm run db:setup

# Idempotently creates the initial Super Admin from BOOTSTRAP_ADMIN_* env vars
npm run db:bootstrap
```
> **Note**: `bootstrapAdmin.js` never logs the password or bcrypt hash and never overwrites or resets an existing Super Admin.

### 5. Run Development Servers
```bash
# Terminal 1: Backend API (default http://localhost:5000)
npm run dev:backend

# Terminal 2: Frontend Vite Dev Server (default http://localhost:5173)
npm run dev:frontend
```

---

## Demo Walkthrough
1. Sign in at `http://localhost:5173/login` using your `BOOTSTRAP_ADMIN_EMAIL` and `BOOTSTRAP_ADMIN_PASSWORD`.
2. Navigate to **User Management → Add User** or **Onboarding** to provision an HR Manager / Employee / Developer account (initial `Pending` accounts cannot sign in until approved to `Active`).
3. Sign in as the newly onboarded user; `must_change_password` enforces a password update before accessing any other routes.
4. Use **Role Modification** to preview current vs. proposed permissions and apply a role change (effective immediately on the user's next API request).
5. Trigger security rules (e.g., 5 failed logins to lock an account, or `403` access attempts) and triage alerts in **Security Alerts** (`Investigating` → `Resolved` with notes).
6. Run **Offboarding** to deactivate a user, revoke all roles, and invalidate active sessions immediately.
7. Inspect **Audit Logs** and download CSV exports from **Reports & CSV**.

---

## Verification Commands
```bash
# Lint backend and frontend
npm run lint

# Run backend (Jest + Supertest) and frontend (Vitest) test suites
npm test

# Run live MySQL integration tests (requires running MySQL + .env + db:setup + db:bootstrap)
RUN_LIVE_DB_TESTS=true npm --prefix backend test

# Build frontend production bundle
npm run build
```

## Documentation
- [Architecture Overview](docs/architecture.md)
- [Database Design](docs/database-design.md)
- [API Documentation](docs/API-documentation.md)
- [Architecture Decisions](docs/decisions.md)
- [Database Setup & Privileges](database/README.md)

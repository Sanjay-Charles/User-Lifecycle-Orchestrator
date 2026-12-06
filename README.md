# User Lifecycle Orchestrator (ULO)

## 1. Project Overview

**User Lifecycle Orchestrator (ULO)** is a cybersecurity project designed to automate and manage user account lifecycles within an organization.

It handles the complete lifecycle of a user account, from onboarding to role changes and offboarding. It helps organizations maintain proper access control, reduce unauthorized access, and improve security monitoring.

### Main Objectives

- Automate user onboarding and account creation.
- Manage user roles and access permissions.
- Support password management and account security.
- Detect suspicious activities and security events.
- Maintain audit logs of user activities.
- Automatically disable accounts during offboarding.

## 2. User Lifecycle Workflow

The system manages users through the following stages:

1. **Onboarding:** Create a new user account and assign appropriate roles.
2. **Active User:** Allow access based on assigned permissions.
3. **Role Modification:** Update user roles and permissions when responsibilities change.
4. **Security Monitoring:** Monitor account activities and identify suspicious events.
5. **Offboarding:** Disable user accounts and revoke access when users leave the organization.

## 3. System Architecture

ULO follows a three-tier architecture.

```text
              ADMIN / USER
                   |
                   v
          FRONTEND (React)
                   |
                   v
          BACKEND (Node.js
             + Express)
                   |
                   v
            DATABASE (MySQL)
                   |
                   v
       USER DATA / ROLES / LOGS
```

### Architecture Components

- **Frontend:** Provides the user interface for administrators and users.
- **Backend:** Handles authentication, business logic, access control, and lifecycle operations.
- **Database:** Stores user information, roles, permissions, and audit logs.

## 4. Technology Stack

| Component | Technologies |
|---|---|
| Frontend | React 18, Tailwind CSS, React Router v7, Axios, Recharts |
| Backend | Node.js, Express.js |
| Authentication | JWT, bcryptjs |
| Validation | Zod |
| Security | Helmet, express-rate-limit, CORS |
| Database | MySQL 8 |
| Background Jobs | node-cron |
| Backend Testing | Jest, Supertest |
| Frontend Testing | Vitest, React Testing Library |
| Code Quality | ESLint |

## 5. Project Structure

```text
User-Lifecycle-Orchestrator/
│
├── backend/
│   ├── src/
│   ├── tests/
│   └── package.json
│
├── frontend/
│   ├── src/
│   ├── public/
│   └── package.json
│
├── database/
│   ├── migrations/
│   ├── seeds/
│   └── README.md
│
├── docs/
│   ├── architecture.md
│   ├── database-design.md
│   ├── api-documentation.md
│   └── decisions.md
│
├── .env.example
├── .gitignore
├── package.json
├── PROJECT_BRIEF.md
├── PROGRESS.md
└── README.md
```

## 6. Features

### Authentication and Authorization
- Secure administrator login.
- Password hashing.
- Role-based access control.
- JWT-based authentication.

### User Management
- Create new user accounts.
- View and manage existing users.
- Update user information.
- Assign and modify user roles.

### User Lifecycle Management
- Manage onboarding.
- Handle role changes.
- Disable accounts during offboarding.
- Manage user account status.

### Security Monitoring
- Monitor important account activities.
- Identify suspicious login attempts.
- Track account lockouts and security events.
- Maintain security-related audit records.

### Audit Logs and Reports
- Record important administrative actions.
- View user activity history.
- Generate and export CSV reports.

## 7. Prerequisites

Install the following software before running the project:

- Node.js 20 or later
- npm 10 or later
- MySQL 8

## 8. Installation and Setup

### Step 1: Install Dependencies

Open a terminal in the project root directory and execute:

```bash
npm run install:all
```

### Step 2: Configure Environment Variables

Create the environment files using the provided `.env.example` templates.

Configure the required database, authentication, and application settings.

The configuration includes:

- Database administrator credentials.
- Database runtime credentials.
- JWT secret.
- Password hashing configuration.
- Password policy settings.
- Account lockout settings.
- Security monitoring settings.
- Initial administrator account settings.

**Important:** Never publish real passwords, API keys, database credentials, or JWT secrets to GitHub.

### Step 3: Set Up the Database

Run:

```bash
npm run db:setup
```

### Step 4: Create the Initial Administrator

Run:

```bash
npm run db:bootstrap
```

### Step 5: Start the Backend

```bash
npm run dev:backend
```

### Step 6: Start the Frontend

Open another terminal in the project root and execute:

```bash
npm run dev:frontend
```

Open the local frontend URL displayed in the terminal.

## 9. Demo Walkthrough

The following workflow demonstrates the main project functionality:

1. Log in as an administrator.
2. Create a new user through onboarding.
3. Verify the newly created user account.
4. Test password change functionality.
5. Modify the user's role and permissions.
6. Review security alerts and account activities.
7. Perform user offboarding.
8. Verify that the offboarded account is disabled.
9. Review audit logs.
10. Export reports in CSV format.

## 10. Testing and Verification

Run the following commands from the project root directory.

### Code Quality

```bash
npm run lint
```

### Automated Tests

```bash
npm test
```

### Production Build

```bash
npm run build
```

Live database tests may require a configured MySQL database and valid environment variables.

## 11. Documentation

Additional project documentation is available in the `docs/` and `database/` directories.

- [System Architecture](docs/architecture.md)
- [Database Design](docs/database-design.md)
- [API Documentation](docs/api-documentation.md)
- [Architecture Decisions](docs/decisions.md)
- [Database Setup & Privileges](database/README.md)

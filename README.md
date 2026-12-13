# HireFlow

HireFlow is a recruitment workflow application with Candidate, Recruiter, Interviewer and platform Admin workspaces. Candidates manage profiles, discover published jobs, apply, follow application history, respond to interview invitations and review offers. Recruiters manage company workspaces and roles, review applicants and skill matches, securely access applicant CVs, schedule conversations, record hiring stages and review evaluations. Interviewers see assigned conversations, record attendance after the scheduled start, and submit evaluations after attended interviews. Admin reviews Recruiter and Interviewer registrations.

## Stack

- Frontend: React, TypeScript, Vite
- Backend: NestJS, TypeScript, TypeORM
- Database: PostgreSQL

## Local development

Use Node.js 20.19+ or 22.12+ and PostgreSQL. Install the frontend and backend dependencies with `npm ci` in each package directory. Copy `backend/.env.example` to `backend/.env`, set `DATABASE_URL` and a private `JWT_SECRET` of at least 32 characters, and keep `CANDIDATE_DEMO_ADAPTERS=false` and `CANDIDATE_DEV_MODE=false` for the shared account and PostgreSQL workflows. Demo adapters are for isolated local development only; the backend fails startup if they are enabled with `NODE_ENV=production`. Set `FRONTEND_ORIGIN` to the frontend origin. Copy `frontend/.env.example` to `frontend/.env.local` if the API URL differs from its local default.

Orca’s role-scoped assistant and recruiter-triggered CV intelligence share one backend-only AI provider configuration. Set `AI_PROVIDER=openai` (the default) with `OPENAI_API_KEY` and optional `OPENAI_MODEL`, or `AI_PROVIDER=groq` with `GROQ_API_KEY` and optional `GROQ_MODEL`. Orca and CV processing remain independently controlled by `ORCA_AI_ENABLED` and `CV_AI_ENABLED`. Groq uses its OpenAI-compatible API; the backend keeps role-scoped read-only tools and validates every structured CV/job result. Provider billing is separate from ChatGPT subscriptions. Never put provider credentials in source control or frontend variables. See [Orca assistant notes](documentation/orca-assistant.md) and [CV/job-skill AI notes](documentation/cv-ai-analysis.md) for setup and limitations.

Review the migration list and the target database before running `npm run migration:run` from `backend/`. TypeORM schema synchronization is disabled and migrations do not run automatically when the server starts. Start the backend with `npm run start:dev` in `backend/` and Vite with `npm run dev` in `frontend/`.

## Verification commands

- Backend tests: `npm test -- --runInBand` in `backend/`
- Backend production build: `npm run build` in `backend/`
- Frontend TypeScript check and production build: `npm run build` in `frontend/`

## Configuration and limitations

Environment variable names and local examples are in `.env.example`, `backend/.env.example`, and `frontend/.env.example`. Never deploy the sample development secrets or enable the candidate demo adapter or development identity in production. Access tokens expire after 15 minutes; refresh sessions are not implemented. CVs and account photos are stored on local disk under private storage paths, so deployment needs durable private storage. Deployment configuration, CI workflows, and production hosting are not included in this repository yet.

See [candidate module integration notes](documentation/candidate-module-integration.md) for API ownership and database details.

The integration guide documents the four workspaces, account approval, protected CV review, AI-assisted CV/job-skill analysis, interview kits and scorecards, offers, notifications, database structure, limitations, and manual verification steps. The local `hireflow` database was read-only checked on 13 December 2026: all nine TypeORM migrations were recorded, with 19 public tables. This describes that local database only; review the migration history and take a verified backup before applying migrations in any other environment. Admin account provisioning is an operator-only `npm run admin:provision` command in `backend/`; it requires process-scoped `HIREFLOW_ADMIN_EMAIL`, `HIREFLOW_ADMIN_NAME`, and `HIREFLOW_ADMIN_PASSWORD` values.
# AI-assisted CV workflow

See [CV and job-skill AI configuration](documentation/cv-ai-analysis.md) for backend-only OpenAI settings, privacy behavior, and score semantics.

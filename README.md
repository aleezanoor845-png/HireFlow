# HireFlow

HireFlow is a recruitment workflow application with Candidate, Recruiter, and Interviewer workspaces. Candidates manage profiles, discover published jobs, apply, follow application history, and respond to interview invitations. Recruiters manage company workspaces and roles, review applicants and skill matches, schedule conversations, record hiring stages, and review evaluations. Interviewers see assigned conversations, record attendance on the scheduled day, and submit evaluations after an attended interview is completed.

## Stack

- Frontend: React, TypeScript, Vite
- Backend: NestJS, TypeScript, TypeORM
- Database: PostgreSQL

## Local development

Use Node.js 20.19+ or 22.12+ and PostgreSQL. Install the frontend and backend dependencies with `npm ci` in each package directory. Copy `backend/.env.example` to `backend/.env`, set `DATABASE_URL` and a private `JWT_SECRET` of at least 32 characters, and set `CANDIDATE_DEMO_ADAPTERS=false` and `CANDIDATE_DEV_MODE=false` when using the shared account and PostgreSQL workflows. Set `FRONTEND_ORIGIN` to the frontend origin. Copy `frontend/.env.example` to `frontend/.env.local` if the API URL differs from its local default.

Review the migration list and the target database before running `npm run migration:run` from `backend/`. TypeORM schema synchronization is disabled and migrations do not run automatically when the server starts. Start the backend with `npm run start:dev` in `backend/` and Vite with `npm run dev` in `frontend/`.

## Verification commands

- Backend tests: `npm test -- --runInBand` in `backend/`
- Backend production build: `npm run build` in `backend/`
- Frontend TypeScript check and production build: `npm run build` in `frontend/`

## Configuration and limitations

Environment variable names and local examples are in `.env.example`, `backend/.env.example`, and `frontend/.env.example`. Never deploy the sample development secrets or enable the candidate demo adapter or development identity in production. Access tokens expire after 15 minutes; refresh sessions are not implemented. CVs and account photos are stored on local disk under private storage paths, so deployment needs durable private storage. Deployment configuration, CI workflows, and production hosting are not included in this repository yet.

See [candidate module integration notes](documentation/candidate-module-integration.md) for API ownership and database details.

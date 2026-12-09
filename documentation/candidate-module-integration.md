# HireFlow module and integration notes

These notes describe the current implementation. The Candidate, Recruiter, and Interviewer workspaces use shared account identities and a PostgreSQL database through NestJS and TypeORM. The application is mounted under `/api`.

## Local setup

Use Node.js 20.19+ or 22.12+, npm, and PostgreSQL. Configure `DATABASE_URL`, a private `JWT_SECRET`, `FRONTEND_ORIGIN`, and the frontend API URL using the provided `.env.example` files. `CANDIDATE_DEMO_ADAPTERS=false` selects the database-backed candidate platform; `CANDIDATE_DEV_MODE=false` disables the local candidate identity fallback. Never use sample secrets in production.

TypeORM schema synchronization and automatic migration execution are disabled. Inspect the migration history and target database before explicitly running migrations. The local database audited for this project already contained all six migrations; do not rerun them there.

Run `npm ci` in `backend/` and `frontend/`. Start the backend with `npm run start:dev` and the frontend with `npm run dev`. Verification commands are `npm test -- --runInBand` and `npm run build` in `backend/`, and `npm run build` in `frontend/`.

## Shared authentication and account

`AuthModule` provides common registration/login, current account, profile name, avatar, JWT and role guards. `POST /api/auth/register` creates accounts through the registration DTO; Candidate registration creates a candidate profile in the same transaction. The DTO accepts Candidate, Recruiter and Interviewer role values, but there is no recruiter/interviewer invitation or approval workflow. Legacy pending candidate account claiming is refused pending a separate identity verification process.

Login is at `/login`; `/register` is the common registration page. Role-specific workspace routing is based on the authenticated role. `ADMIN` is a role value, not an implemented admin workspace. There is no Employee module.

## Candidate API

Candidate-owned routes are guarded by `CandidateIdentityGuard`; interview response routes also use JWT and Candidate role guards.

| Method | Route | Purpose |
|---|---|---|
| GET | `/api/candidate/me/dashboard` | Candidate summary |
| GET/PATCH | `/api/candidate/me/profile` | Read/update profile |
| GET | `/api/candidate/skills/catalog` | Canonical skill catalog in DB mode |
| GET/POST | `/api/candidate/me/skills` | List/add candidate skills |
| DELETE | `/api/candidate/me/skills/:skillId` | Remove selected skill |
| POST/GET/DELETE | `/api/candidate/me/cv` | Upload, download own CV, remove CV |
| GET | `/api/candidate/jobs` | Search published jobs |
| GET | `/api/candidate/jobs/:jobId` | Read published job |
| POST | `/api/candidate/jobs/:jobId/applications` | Apply to a job |
| GET | `/api/candidate/me/applications` | List own applications |
| GET | `/api/candidate/me/applications/:applicationId` | Read own application/history |
| GET | `/api/candidate/me/interviews` | Read interviews for own applications |
| PATCH | `/api/candidate/me/interviews/:interviewId/response` | Accept/decline and optional reason |

`CandidateModule` uses `CandidateDatabasePlatform` and `CandidateDatabaseSkillCatalog` unless `CANDIDATE_DEMO_ADAPTERS=true`, which selects isolated demo adapters. Demo mode is not persistent and is not suitable for production. Profile and skill services use database entities. Candidate applications and interviews share recruiter/interview records rather than separate mock stores in DB mode.

## Recruiter API

Recruiter routes require JWT and RECRUITER role; service checks company membership/ownership.

| Method | Route | Purpose |
|---|---|---|
| GET | `/api/recruiter/me/dashboard` | Recruiter workspace totals |
| GET | `/api/recruiter/me/companies` | List workspaces |
| POST | `/api/recruiter/companies` | Create company workspace |
| GET/PATCH | `/api/recruiter/companies/:companyId` | Read/update company |
| GET | `/api/recruiter/skills` | Skill catalog |
| GET/POST | `/api/recruiter/companies/:companyId/jobs` | List/create roles |
| PATCH/DELETE | `/api/recruiter/companies/:companyId/jobs/:jobId` | Edit/delete a role when allowed |
| GET | `/api/recruiter/companies/:companyId/applications?jobId=...` | Review applicants |
| PATCH | `/api/recruiter/companies/:companyId/applications/:applicationId/stage` | Change stage and append history |

Closed roles can be revealed in the UI and deleted only when business constraints permit. Application-stage updates persist the current status and history transactionally. Skill similarity uses the database skill catalog and weighted cosine calculation; see `backend/src/recruiter/skill-similarity.ts`.

## Interview API

Recruiter interview endpoints require JWT and RECRUITER role; candidate responses require Candidate role; assigned interview endpoints require Interviewer role and service-level assignment checks.

| Method | Route | Purpose |
|---|---|---|
| GET | `/api/recruiter/interviewers` | List active interviewer accounts |
| GET | `/api/recruiter/companies/:companyId/interviews` | List company interviews |
| POST | `/api/recruiter/companies/:companyId/applications/:applicationId/interviews` | Schedule/assign interview |
| PATCH | `/api/recruiter/companies/:companyId/interviews/:interviewId` | Reschedule/cancel eligible interview |
| PATCH | `/api/candidate/me/interviews/:interviewId/response` | Candidate availability response |
| GET | `/api/interviewer/me/interviews` | List assigned interviews |
| PATCH | `/api/interviewer/interviews/:interviewId/attendance` | Record attendance/no-show on scheduled date |
| POST | `/api/interviewer/interviews/:interviewId/evaluation` | Submit eligible evaluation |

Interview availability and interviewer-recorded attendance are separate fields. Attendance is restricted to scheduled interviews on the scheduled calendar date. Evaluation is tied to an assignment and an attended/completed interview. Legacy completed interviews can have pending attendance because the prior workflow did not separately record it; the UI labels this as not separately recorded rather than inventing historical attendance.

## Data ownership and uploads

`users` is the shared identity table. `candidate_profile` belongs to one user; skills connect through `candidate_skill`. Companies, memberships, jobs, required skills, applications and application stage history are shared across Candidate/Recruiter workflows. Interviews connect applications to assignments and evaluations. See `backend/src/database/migrations/` for authoritative foreign keys, constraints and indexes; entity classes often use scalar FK IDs rather than ORM relationship decorators.

CVs and account avatars are validated and stored on local private disk. CV retrieval is authenticated and candidate-scoped. Local disk is not durable on ephemeral hosting; deployment needs persistent private storage. No public CV URL should be exposed.

## Validation and API behavior

Nest global `ValidationPipe` transforms DTOs, whitelists known fields and rejects unknown fields. DTOs validate account/profile, company, job, application, interview, response, attendance and evaluation input. Database constraints enforce additional uniqueness, enum-like values and integrity. Application deadline can be today or later; earlier dates are rejected in DTO/service and frontend.

Expected errors are returned through Nest HTTP exceptions. Frontend feature API helpers send bearer tokens and present readable loading, empty, success and error states. Do not suppress unexpected persistence errors.

## Storage and migration safety

`AppModule` and `backend/src/database/data-source.ts` register the same entities and six migrations. TypeORM `synchronize` and `migrationsRun` are false. Migrations are explicit and must be reviewed against target migration history/schema before execution. Never seed or run migration commands against a database containing important records without a reviewed plan and backup.

The six migrations create candidate profile/skills; shared users; recruiter/company/job/application tables; interview/assignment/evaluation tables; required-skill weights; and interview availability/attendance/cancellation outcomes. The local `hireflow` database was inspected read-only and contained all six.

## Current limitations

- No refresh-token workflow; access tokens expire after 15 minutes.
- Candidate pending-identity claim requires an unimplemented verification process.
- No Employee or Admin workspace.
- No dedicated offer-letter acceptance/negotiation workflow.
- Skill matching uses exact skill IDs, not aliases/fuzzy matching; empirical performance evaluation is absent.
- CV/avatar local disk needs persistent private storage for production.
- No deployment configuration or CI workflow is included.

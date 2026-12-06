# Candidate module: run notes and integration contracts

The candidate module includes the candidate workspace UI, candidate profile and skill-link persistence, private CV storage, and adapters for job, application, interview, and skill data. The Recruiter workspace now manages company profiles, jobs, and application stages through the shared User identities.

## Local development

Prerequisites: Node.js 20.19+ or 22.12+, PostgreSQL, and npm.

1. Copy `backend/.env.example` to `backend/.env`; set `DATABASE_URL` to a local PostgreSQL database you own.
2. In `backend/`, run `npm ci`, `npm run migration:run`, then `npm run start:dev`.
3. In `frontend/`, run `npm ci` and `npm run dev`.
4. Open the Vite URL (normally `http://localhost:5173`). `frontend/.env.example` shows the API URL setting.

`CANDIDATE_DEV_MODE=true` enables one fixed local candidate identity only when the shared authentication middleware has not attached `request.user`. Turn it off when using shared authentication. `CANDIDATE_DEMO_ADAPTERS=true` enables in-memory sample jobs, applications, interviews, and skills; changes to those sample datasets are lost when the backend restarts. Set it to `false` after the recruiter platform migration is applied to use persistent published jobs, applications, and the shared skill catalog. Interviews remain empty until the Interview module is integrated. Candidate profile and skill-link records always use PostgreSQL. These flags are for local development only and are not a substitute for shared services.

The additive `RecruiterPlatform1795973048000` migration creates the companies, recruiter memberships, shared skills, jobs, required-job-skills, applications, and application-stage-history tables. It is registered after the Candidate and shared User migrations and is not run automatically. Recruiter accounts must already be active shared Users with the `RECRUITER` role; public registration currently creates Candidate accounts only.

The Recruiter frontend is available at `/recruiter/login`. Its access token is kept in tab-scoped session storage for the existing 15-minute access-token lifetime; refresh sessions are not implemented yet.

CV files are stored under `backend/private/cvs` by default, outside the public web root and ignored by Git. Keep this folder private and configure durable private storage for deployment. Uploads are limited to 5 MiB and validated against extension, MIME type, and a file signature; retrieval is through the candidate-owned API route.

## Candidate API currently exposed

All routes have the `/api` prefix. Protected candidate routes expect the shared auth layer to put the authenticated identity on `request.user` with `id` or `sub`, a `role` equal to `CANDIDATE`, and optional `displayName` or `name`. Missing roles are rejected. The optional name is used only for the dashboard greeting; the shared User entity remains the source of account identity. The local identity guard is intentionally small and must be replaced or composed with the team's shared guard at integration time.

| Method | Route | Use |
| --- | --- | --- |
| GET/PATCH | `/candidate/me/profile` | Read/update candidate-owned professional profile fields |
| GET | `/candidate/skills/catalog` | List skills from the temporary catalog adapter |
| GET/POST | `/candidate/me/skills` | List selected skills / add `{ "skillId": "<shared-skill-uuid>" }` |
| DELETE | `/candidate/me/skills/:skillId` | Remove a selected skill |
| POST/GET | `/candidate/me/cv` | Upload multipart field `file` / securely retrieve own CV |
| GET | `/candidate/jobs` | Search/filter published jobs (temporary adapter) |
| GET | `/candidate/jobs/:jobId` | Read a published job (temporary adapter) |
| POST | `/candidate/jobs/:jobId/applications` | Submit one application (temporary adapter) |
| GET | `/candidate/me/applications` | List own applications (temporary adapter) |
| GET | `/candidate/me/applications/:applicationId` | Read own application and stage history (temporary adapter) |
| GET | `/candidate/me/interviews` | Read candidate-visible interviews (temporary adapter) |
| GET | `/candidate/me/dashboard` | Candidate-owned summary view over profile and platform data |

Profile DTO validation is server-side; unknown fields are rejected. Job search accepts `search`, `location`, `employmentType`, `workMode`, `page`, `limit` (1–50), and `sort` (`newest` or `deadline`). A duplicate demo application returns HTTP 409.

## Shared integration decisions to agree before replacing adapters

1. **Authentication (Abdul/shared):** guard order and identity shape. The candidate feature expects `request.user.id` (or `sub`) and a candidate role. Agree on role enum spelling and whether the auth guard is global or route-scoped. The frontend API client exposes a token-provider hook; wire that to the shared session without adding another login or JWT implementation.
2. **User/profile ownership:** the shared `User` remains the source of account name and email. This module does not duplicate those fields or provide account identity edits. Agree on a `GET /users/me` response and which shared service edits name/email before adding them to candidate profile view/edit. Candidate-owned fields remain title, location, phone, summary, years of experience, LinkedIn, portfolio, skills, and CV.
3. **Skills (shared):** `candidate_skill.skill_id` is a scalar UUID association and the current catalog is temporary. Replace `CandidateDemoSkillCatalog` with the canonical Skill repository/service and agree on skill UUID, label/category, and filtering for active skills. Add the approved foreign key/relation via a reviewed migration when the canonical Skill schema is known.
4. **Jobs (Ayesha/shared):** replace `CandidatePlatformPort.searchJobs/getJob` with read-only queries against the canonical published Job API/repository. Agree on field names for company name, job status, location/work mode, required skills, deadline/time zone, pagination, and visibility rules.
5. **Applications (Ayesha/shared):** the current UI calls `POST /candidate/jobs/:jobId/applications`, matching the proposal's candidate-facing example. The team guide also describes a body-based `/applications` option; choose one canonical contract before integration. Application creation must enforce a database unique constraint for `(candidate_id, job_id)` and validate job openness on the server. The candidate response should include own application id, job summary, status, submission date, and candidate-visible stage history ordered oldest first. Application lists and recent activity should be ordered newest first. Recruiter stage writes remain owned by the recruiter module.
6. **Interviews (Abdul/shared):** provide read-only candidate-visible interviews linked to the candidate's applications, including starts-at with timezone, type/location or meeting link, status, and cancellation/reschedule behavior. Scheduling and assignment remain outside this module.
7. **CV retrieval for reviewers:** agree on a backend-only authorized service contract for recruiters; do not make CV URLs public. Confirm upload policy and private storage choice for deployment.
8. **Database integration:** this branch migration creates only `candidate_profile` and `candidate_skill`. `candidate_profile.user_id` and `candidate_skill.skill_id` intentionally have no shared-table foreign keys until the canonical User/Skill entities and ownership are agreed. Do not add duplicate shared entities or enable TypeORM `synchronize`.
9. **Brand asset:** `frontend/public/assets/hireflow-orca.png` is copied byte-for-byte from the supplied black orca logo reference. Replace it only if the team identifies a different approved original asset; do not redraw or recolor it.

The sample adapters are deliberately isolated behind `CandidatePlatformPort` and `SkillCatalogPort`, so replacing shared dependencies does not require rewriting the candidate pages or candidate-owned profile/CV services.

## Patterns for the rest of the team

- Keep feature code inside `frontend/src/features/<feature>/`; use `pages/` for route screens, `components/` for reusable UI, `services/` for API calls, and a feature `types.ts` for that feature's request/response shapes. Use PascalCase React components and camelCase values/functions.
- Keep HTTP calls in a feature API service. It sets shared headers, applies the shared token provider, and converts API errors into readable messages; pages handle loading, success, empty, and error states.
- In NestJS, controllers map routes and validated DTOs to services. Services own business rules and TypeORM calls. Keep entities table-focused, use migrations for schema changes, and keep `synchronize` disabled.
- Use kebab-case filenames and PascalCase class/entity/DTO names. Validate request bodies with DTO decorators; global validation removes no fields silently and rejects unknown fields.
- Return Nest exceptions for expected failures (`400` validation, `401` unauthenticated, `403` wrong role, `404` missing owned resource, `409` duplicate, `503` shared adapter unavailable). Do not catch and suppress unexpected persistence errors.
- Put temporary or shared integration behind a clearly named adapter/port and a feature flag. A demo adapter must not be presented as persistent or production-integrated.

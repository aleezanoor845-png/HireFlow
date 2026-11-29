# HireFlow Candidate Module Handoff

This document records the candidate feature as implemented on `feature/candidate-experience`. It distinguishes persistent candidate-owned data from the current in-memory development adapters. Shared-module contracts below are proposals for team agreement, not claims about APIs that already exist.

## Architecture and folders

### Frontend

- `frontend/src/app/App.tsx` defines the candidate routes.
- `frontend/src/features/candidate/pages/` contains dashboard, profile, jobs, job details, application list/details, and interviews screens.
- `frontend/src/features/candidate/components/` contains the candidate shell, reusable UI, and autocomplete field.
- `frontend/src/features/candidate/services/api.ts` sends `/api` requests and attaches a token supplied through `setCandidateAccessTokenProvider`.
- `frontend/src/features/candidate/validation/` contains profile field validation mirrored by the backend rules.
- `frontend/src/features/candidate/styles/candidate.css` contains the ocean palette, editorial layouts, responsive breakpoints, and reduced-motion rules.
- The supplied orca mark is served from `frontend/public/assets/hireflow-orca.png`.

### Backend

- `backend/src/candidate/candidate.controller.ts` defines candidate HTTP routes.
- `backend/src/candidate/candidate.service.ts` coordinates profile, skills, and platform reads.
- `backend/src/candidate/services/` contains profile, skill-link, and private CV operations.
- `backend/src/candidate/dto/` validates request bodies and job-search query parameters.
- `backend/src/candidate/validation/` contains server-authoritative profile validation.
- `backend/src/candidate/platform/` defines replaceable platform/catalog ports and the current development adapters.
- `backend/src/candidate/entities/` contains only candidate-owned TypeORM entities.
- `backend/src/database/migrations/1795973046000-CandidateSchema.ts` creates the candidate-owned tables.

## Data ownership and database

Candidate-owned persistent data is stored in:

- `candidate_profile`: one row per shared `user_id` (unique), professional fields, and private CV metadata/storage key.
- `candidate_skill`: a composite primary key on `(candidate_profile_id, skill_id)`, preventing duplicate candidate-skill links. `candidate_profile_id` references the candidate profile with cascade deletion. `skill_id` is a scalar shared-skill identifier and has an index; it has no shared `Skill` foreign key yet.

The shared `User` entity is not duplicated. `candidate_profile.user_id` is a scalar UUID with a uniqueness constraint and intentionally has no User foreign key until the canonical shared entity and migration contract are agreed. Jobs, applications, interviews, and skill catalog records are not candidate-owned entities in this feature.

TypeORM `synchronize` and automatic migrations are disabled. The existing migration is the only candidate schema migration found. No additional candidate table or schema change is currently justified by the implemented requirements; do not add one without a reviewed need. The CV directory is private (`backend/private/cvs` by default), excluded from the public web root, and should be replaced with durable private object storage for deployment.

Read-only audit on 2026-11-30 connected to the local `hireflow` database in a `READ ONLY` transaction: 1 profile, 1 candidate-skill link, 1 CV metadata row; CV metadata was complete, the migration record existed, and the referenced stored file was present. No profile values or file contents were read into the report. After that audit, the local API process was restarted without running migrations or schema synchronization, the frontend was reloaded, and the existing profile and CV metadata were returned again. No profile, skill, or CV write was made during verification.

## Current API contracts

All endpoints below are prefixed by `/api`. “Demo adapter” means the result is temporary/in-memory and not production-persistent.

| Method and route | Request | Actual response/use |
| --- | --- | --- |
| `GET /candidate/me/profile` | None | Profile object: `id`, `currentTitle`, `location`, `phoneNumber`, `professionalSummary`, `yearsExperience`, `linkedinUrl`, `portfolioUrl`, `cv` (`originalName`, `mimeType`, `sizeBytes`, `uploadedAt`) or `null`, `completion`, and `completionMilestones` (`key`, `label`, `target`, `complete`). Creates an empty row only when no profile exists. |
| `PATCH /candidate/me/profile` | JSON: the same editable profile fields; unknown properties are rejected | Updated profile object. Title, location, and summary are required; phone, experience, URLs are optional. Invalid merged profiles return HTTP 400 without saving. |
| `GET /candidate/skills/catalog` | None | `Skill[]`: `{ id, name, category }`. Current source is the demo catalog. |
| `GET /candidate/me/skills` | None | Candidate’s selected `Skill[]`. |
| `POST /candidate/me/skills` | JSON `{ "skillId": "<uuid>" }` | Added `Skill`; missing catalog id returns 404, duplicate link returns 409. |
| `DELETE /candidate/me/skills/:skillId` | UUID path parameter | `{ "removed": true }`; only a link under the authenticated candidate profile is deleted. |
| `POST /candidate/me/cv` | Multipart field `file` | CV metadata `{ originalName, mimeType, sizeBytes, uploadedAt }`; 5 MiB limit. Replacement validates and stores the new file before switching metadata and removing the previous file. |
| `GET /candidate/me/cv` | None | Private file stream with content type and attachment filename; scoped to the authenticated candidate. |
| `DELETE /candidate/me/cv` | None | `{ "removed": true }`; file is staged, metadata is cleared, and the file is restored if metadata persistence fails. |
| `GET /candidate/jobs` | Query: `search`, `location`, `employmentType`, `workMode`, `page`, `limit` (1–50), `sort` (`newest` or `deadline`) | `{ items: CandidateJob[], total }`. Current source is the demo platform adapter. |
| `GET /candidate/jobs/:jobId` | Job id | Published `CandidateJob` or 404. Demo adapter. |
| `POST /candidate/jobs/:jobId/applications` | No body | `CandidateApplication`: `id`, `jobId`, `jobTitle`, `companyName`, `status`, `submittedAt`, `history[]`. Duplicate demo application returns 409. Demo adapter. |
| `GET /candidate/me/applications` | None | Candidate-scoped `CandidateApplication[]`. Demo adapter. |
| `GET /candidate/me/applications/:applicationId` | Application id | Candidate-scoped application and recorded stage history or 404. Demo adapter. |
| `GET /candidate/me/interviews` | None | Candidate-scoped `CandidateInterview[]`: `id`, `applicationId`, `jobTitle`, `companyName`, `startsAt`, `interviewType`, `status`. Demo adapter. |
| `GET /candidate/me/dashboard` | None | `candidateName`, `profileCompletion`, application/interview `stats`, `currentApplication`, `recentActivity[]`, `upcomingInterviews[]`, `skillCount`, `monthlyApplications[]`, and `developmentData`. Application/interview/activity data is temporary while the demo adapter is active. |

`CandidateJob` fields are `id`, `title`, `companyName`, `location`, `employmentType`, `workMode`, `description`, `requiredSkills`, `postedAt`, `deadline`, and `status`. The demo adapter currently returns four local sample openings. The autocomplete reads only the server’s current role results and skill catalog; it does not claim to search a live external directory.

## Authentication, privacy, and ownership

`CandidateIdentityGuard` accepts a shared-auth-populated `request.user.id` or `sub` only when the role is `CANDIDATE`. In local development, `CANDIDATE_DEV_MODE=true` supplies one configured identity when shared middleware did not attach a user. Turn this fallback off during integration. The frontend token-provider hook must be connected to the shared login/session; this feature does not implement login or duplicate JWT handling.

Every profile, skill-link, CV, application, and interview read/write uses the authenticated candidate id or the candidate profile resolved from it. CV storage keys are not exposed in profile responses. Retrieval and deletion are private API operations; do not expose public file URLs.

## Environment and local run

`backend/.env.example` lists the current keys (use a local `.env`, never commit secrets):

- `PORT`, `DATABASE_URL`
- `CANDIDATE_DEV_MODE`, `CANDIDATE_DEV_USER_ID`, `CANDIDATE_DEV_DISPLAY_NAME`
- `CANDIDATE_DEMO_ADAPTERS`
- `CANDIDATE_CV_STORAGE_DIR`, `CANDIDATE_CV_MAX_BYTES`
- `FRONTEND_ORIGIN`

The frontend reads `VITE_API_BASE_URL` from `frontend/.env.example` (defaults in the API client to `http://localhost:3000/api`).

From `backend/`: `npm ci`, review the local database URL, run the approved migration once with `npm run migration:run`, then `npm run start:dev`. From `frontend/`: `npm ci`, then `npm run dev`. Do not run a migration against a shared or non-local database without team approval. Builds and tests: backend `npm test -- --runInBand` and `npm run build`; frontend `npm run build`.

## Temporary adapters and required replacements

`CANDIDATE_DEMO_ADAPTERS=true` enables in-memory job, application, interview, activity, and skill-catalog data. Applications submitted through this adapter disappear on backend restart. The profile, selected skill links, CV metadata, and private CV files use PostgreSQL/filesystem storage. When the demo flag is off, platform/catalog requests return HTTP 503 until shared contracts are implemented. Dashboard labels the demo state; job search suggestions reflect the same temporary data when it is enabled.

Replace `CandidateDemoPlatform` and `CandidateDemoSkillCatalog` behind `CandidatePlatformPort` / `SkillCatalogPort` with the agreed shared repositories/services. Keep profile and CV ownership inside the candidate service. No auth, recruiter, company, job-management, recruitment-stage, or interviewer-assignment module was created here.

## Shared decisions to agree (proposals, not existing contracts)

- **Abdul Ahad / shared authentication:** agree the shared guard order, role enum, token/session integration, and stable `request.user` identity shape. Existing candidate code requires candidate id/sub and role; display name is only a greeting input.
- **Ayesha / jobs and applications:** agree the canonical published-job read contract, required job fields and visibility rules; select one application submission route/body; define unique `(candidate, job)` behavior and candidate-visible stage history. The current route/body above is only the local implementation.
- **Abdul Ahad / interviews and shared skill vocabulary:** agree candidate-visible interview fields/time zones and the canonical Skill catalog id/name/category plus active/retired behavior. Scheduling, evaluation, shared entities, and role assignment remain outside this module.
- **All three owners:** agree User and Skill foreign-key migrations only after canonical entities exist; agree reviewer-authorized CV retrieval without public URLs; verify environment ownership and deployment storage.

## Integration checklist

- [ ] Candidate owner: keep the candidate routes, profile validation, private CV ownership, and this handoff aligned with tested code; provide API examples using a local test identity.
- [ ] Ayesha: confirm the published-job and candidate-application contract, persistence/duplicate semantics, and stage-history visibility before replacing the demo platform port.
- [ ] Abdul Ahad: confirm shared auth identity/role and token wiring; confirm interview and skill catalog contracts before replacing their adapters.
- [ ] All three: review shared IDs/foreign keys and migration plan together; keep `synchronize: false`; run candidate workflows against agreed local integration data before merging.

## Verification status and remaining work

- Implemented candidate-owned flows: profile, skill links, CV upload/download/removal, job browsing, application tracking, interviews, and dashboard routes.
- Persistent local records observed in PostgreSQL: profile, skill link, CV metadata; one matching private CV file was present during the read-only audit.
- Current in-memory/sample behavior: job search, applications, interviews, activity, and skill catalog.
- Verified locally on 2026-11-30: backend suite (9 suites, 76 tests), backend production build, frontend production build, `git diff --check`, and a read-only profile reload after restarting the local API.
- Browser-checked at 1440, 1024, 600, and 390 CSS pixels; the overview, profile, jobs, job detail, applications, application detail, and interviews routes rendered, with no document-level horizontal overflow at the measured widths. The application detail was also visually checked at 390 px. The 1152/960/720 CSS-pixel checks approximate the available layout width at 125/150/200% zoom; actual browser zoom controls were not changed.
- Browser-tested role, skill, company, and location suggestions from the available local role/catalog data; keyboard selection worked. CV picker errors were checked using disposable generated MP4, PNG, ZIP, renamed-PDF, and over-limit fixtures. The browser confirm dialog for Remove CV was opened and dismissed; the existing CV was not removed or replaced.
- The current local profile has three incomplete milestones under the stricter validation rules. Those existing values were not edited; the candidate needs to correct them through the profile UI.
- Not manually verified: successful browser upload/replacement/removal using valid PDF, DOC, or DOCX files, or persistence across an OS-level/application restart. Unit tests use temporary CV fixtures and verify replacement/removal behavior without changing the user's saved CV. Shared team integration contracts also remain unverified.
- Candidate name validation remains owned by the shared auth/User module; see `SHARED_AUTH_CANDIDATE_NAME_VALIDATION.md`.

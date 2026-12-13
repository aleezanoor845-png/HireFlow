# HireFlow implementation and integration guide

This guide reflects the source tree on `main` after the central account approval, applicant CV analysis, offer letter, and interview workflow improvements. It distinguishes code inspection and automated checks from actions that still require a live manual walkthrough. HireFlow is a university recruitment workflow project; it is not yet deployed or production-hardened.

## System overview

HireFlow coordinates a recruitment process across three user-facing workspaces and a platform-level Admin workspace:

- **Candidate** manages a profile, confirmed skills, a private CV, job applications, application history, interview availability, and offers.
- **Recruiter** manages company workspaces, roles, applicants, interview scheduling and decisions, candidate CV review, and generated offer letters.
- **Interviewer** reviews assigned conversations, candidate responses and profile details, records attendance after the scheduled start, and submits an evaluation only after attended completion.
- **Admin** reviews pending Recruiter and Interviewer account registrations, approves or rejects them, and reviews basic account and company records.

There is no Employee workspace. Admin is a supported role and workspace; public registration explicitly excludes it. An Admin account is provisioned by an operator using the controlled `npm run admin:provision` command in `backend/`, not through public registration.

## Technology and runtime architecture

The frontend is React with TypeScript, Vite, React Router and feature-oriented page/service/component folders. It uses React Hooks and local component state; the repository does not use Redux. API helpers use `fetch`, read the access token from the shared session utility, and send it as a bearer token. Candidate, Recruiter, Interviewer and Admin routes render role-appropriate layouts and pages.

The backend is NestJS with TypeScript. Controllers expose REST endpoints under `/api`, services enforce workflow rules and use TypeORM repositories or parameterized PostgreSQL queries. `AppModule` registers the application modules, PostgreSQL connection, entities and migrations. `ValidationPipe` runs with `transform`, `whitelist` and `forbidNonWhitelisted`. TypeORM `synchronize` and automatic migration execution are disabled.

The local database uses PostgreSQL database `hireflow` through `DATABASE_URL`. Credentials are not included here. The datasource and application both require that variable. `FRONTEND_ORIGIN` controls CORS; `JWT_SECRET` is validated by the auth configuration and must be private and sufficiently long. Frontend API configuration is `VITE_API_BASE_URL` (default local URL is `http://localhost:3000/api`).

## Authentication and approval

`AuthController` exposes `POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/me`, profile-name update, and avatar upload/read/delete routes. Passwords are hashed with Node.js `scrypt`; access JWTs carry the user ID and role, use the configured issuer/audience, and expire after 15 minutes. Refresh tokens and email-ownership verification are not implemented.

Registration accepts a valid email address from any domain. Email is trimmed and lowercased, and format validation does not prove mailbox ownership. Candidate registration creates an active account and candidate profile transactionally. Recruiter and Interviewer registration creates a pending account and returns `pendingApproval` without a token. Recruiter registration also captures the requested company name. Pending/rejected/suspended accounts cannot log in; the JWT guard additionally checks that the current user is active, so a pending account cannot bypass the approval screen by calling protected APIs directly.

Admin routes are protected by `JwtAuthGuard` and `RolesGuard` with `ADMIN`. Account approval/rejection is transactionally recorded with reviewer ID, timestamp and optional note. Approving a Recruiter creates the requested company and its OWNER membership in the same transaction as account activation. A case-insensitive advisory transaction lock and duplicate-name check protect this workflow. Interviewer approval activates the account for recruiter assignment. Repeated review attempts conflict rather than silently changing an already reviewed account.

Admin provisioning is a deliberate operator action and requires the account-review migration to have been applied first. Set process-scoped `HIREFLOW_ADMIN_EMAIL`, `HIREFLOW_ADMIN_NAME`, and `HIREFLOW_ADMIN_PASSWORD`, then run `npm run admin:provision` from `backend/`. It refuses to reuse an existing email, hashes the password, creates one ACTIVE ADMIN user, and never prints the password. Do not put credentials in source control or paste secrets into logs.

## Workspaces and routes

### Candidate

Main routes are `/`, `/jobs`, `/jobs/:jobId`, `/applications`, `/applications/:applicationId`, `/interviews`, `/offers`, and `/profile`. The dashboard and API read persistent candidate, application, interview and offer information; recommended job cards are fetched from the job endpoint rather than held as durable browser data.

Key endpoints:

| Method and endpoint | Responsibility |
|---|---|
| `GET /api/candidate/me/dashboard` | Candidate summary and application activity |
| `GET/PATCH /api/candidate/me/profile` | Read and save the authenticated profile |
| `GET /api/candidate/skills/catalog` | Read shared skill choices |
| `GET/POST /api/candidate/me/skills`, `DELETE .../:skillId` | Maintain candidate-confirmed skills |
| `POST/GET/DELETE /api/candidate/me/cv` | Upload, read or remove the candidate's CV |
| `GET /api/candidate/jobs`, `GET .../:jobId` | Browse published jobs |
| `POST /api/candidate/jobs/:jobId/applications` | Apply using the authenticated candidate profile |
| `GET /api/candidate/me/applications`, `GET .../:applicationId` | View own applications and stage history |
| `GET /api/candidate/me/interviews` | Read interviews linked to own applications |
| `PATCH /api/candidate/me/interviews/:interviewId/response` | Confirm or decline before interview start |
| `GET /api/candidate/me/offers` | Read offer letters attached to own applications |
| `PATCH /api/candidate/me/offers/:offerId/acknowledge` | Record first view, without changing it on later views |

Candidate-owned profile/application routes use the authenticated identity and candidate guards. An application is stored in `applications` and a status change is represented in `application_stage_history`; the UI reads the persisted history. Interview availability and its reason are stored on `interviews`. The offer screen displays the generated letter and can print it; opening/acknowledging the offer does not constitute legal acceptance or negotiation.

### Recruiter

Main routes start at `/recruiter` and company workspaces `/recruiter/companies/:companyId`, including roles, applicant review and interview schedule pages. Recruiter endpoints require an active `RECRUITER` JWT and every company-specific service checks membership. Owners and hiring managers can change company details; all membership roles are constrained by company-level service checks.

| Method and endpoint | Responsibility |
|---|---|
| `GET /api/recruiter/me/dashboard` | Company totals, pipeline metrics and recent applications from PostgreSQL |
| `GET /api/recruiter/me/companies`, `POST /api/recruiter/companies` | List/create company workspaces |
| `GET/PATCH /api/recruiter/companies/:companyId` | Read/update an authorized company |
| `GET /api/recruiter/skills` | Read the common skill catalog |
| `GET/POST /api/recruiter/companies/:companyId/jobs` | List/create jobs |
| `PATCH/DELETE /api/recruiter/companies/:companyId/jobs/:jobId` | Edit a role or delete only when constraints allow |
| `GET /api/recruiter/companies/:companyId/applications?jobId=...` | Review company applicants, history and confirmed-skill match |
| `PATCH /api/recruiter/companies/:companyId/applications/:applicationId/stage` | Perform an allowed stage transition and save history |
| `GET /api/recruiter/companies/:companyId/applications/:applicationId/cv` | Stream a CV only after membership, job ownership and application checks |
| `GET .../:applicationId/cv/skills` | Extract CV skill suggestions and compare them with the job |
| `GET /api/recruiter/interviewers` | List active Interviewer accounts |
| `GET /api/recruiter/companies/:companyId/interviews` | Company interview history, candidate response and evaluations |
| `POST /api/recruiter/companies/:companyId/applications/:applicationId/interviews` | Schedule and assign interviewers |
| `PATCH /api/recruiter/companies/:companyId/interviews/:interviewId` | Reschedule or cancel an eligible scheduled interview |

Dashboard metrics are query results over company jobs, applications and interviews. The overview includes published-role summaries, upcoming company interviews and recent applications. Sidebar links open the selected company’s Jobs, Applicants and Interviews areas; the company selector is shown when the user belongs to multiple companies. Applicant review shows candidate profile and stage history. A recruiter can separately request CV analysis to see explicitly evidenced CV skills, matched and missing job requirements, and a deterministic CV-based score; candidate-confirmed profile skills are shown separately and do not contribute to that score. CV access is a protected stream and never returns a storage path or public URL.

### Interviewer

The `/interviewer` workspace sidebar provides Overview, My Interviews, Evaluations and History views over the authenticated interviewer’s assigned interview endpoint. Overview counts today’s interviews using Asia/Karachi, upcoming interviews, evaluations due and completed interviews. Scheduled and History retain the show-cancelled control. Evaluation cards include completed interviews and previously submitted feedback; the backend still enforces assigned-interviewer and attended-completed rules.

| Method and endpoint | Responsibility |
|---|---|
| `GET /api/interviewer/me/interviews` | Read only interviews assigned to the authenticated interviewer |
| `PATCH /api/interviewer/interviews/:interviewId/attendance` | Record ATTENDED or NO_SHOW for an assigned, scheduled interview after its start time |
| `POST /api/interviewer/interviews/:interviewId/evaluation` | Save one evaluation for an assigned interview that is COMPLETED and ATTENDED |

Attendance recording uses a transaction and row lock. ATTENDED changes the interview to COMPLETED; NO_SHOW changes it to NO_SHOW. The evaluation is keyed to the interview and assigned interviewer, with a uniqueness constraint and score/feedback checks. Recruiter cancellation/reschedule is only available while the interview is scheduled. Terminal interviews (COMPLETED, NO_SHOW, CANCELLED) cannot be reopened, rescheduled or changed by ordinary recruiter updates. Attendance cannot be recorded before the scheduled instant, even if the calendar date matches. Scheduling is permitted for a future time later today; past instants are rejected.

### Admin

Admin pages use `/admin` and provide overview cards, pending requests, role-specific account directories, account details, a company directory and company details. `GET /api/admin/dashboard` returns real role and activity counts; `GET /api/admin/accounts/pending` returns pending Recruiter/Interviewer requests; `PATCH /api/admin/accounts/:accountId/review` records a decision; `GET /api/admin/accounts` supports role/status/search/sort/page filters and returns only basic account/review/company association data; `GET /api/admin/accounts/:accountId` returns registration details and memberships; `GET /api/admin/companies` returns company registration fields, owner and member count; and `GET /api/admin/companies/:companyId` returns stored company fields and member accounts. These endpoints do not return password hashes, tokens, CVs or candidate profile data. No company verification action is implemented. All endpoints enforce ADMIN server-side; frontend role checking is an additional presentation guard.

## Database model and migrations

The TypeORM entities are registered in both `AppModule` and `database/data-source.ts`. The implementation uses UUID keys and scalar foreign-key properties; relations are frequently expressed in query-builder joins rather than TypeORM relation decorators. Important tables/entities are:

| Entity/table | Purpose and core links |
|---|---|
| `User` / `users` | Shared account identity, role/status, credentials, profile name, requested company and review metadata |
| `CandidateProfile` / `candidate_profile` | Candidate-only profile and CV metadata/storage key; one candidate profile belongs to one user |
| `CandidateSkill` / `candidate_skill` | Join between profile and canonical `Skill`; unique candidate/skill pair |
| `Skill` / `skills` | Shared catalog used by Candidate, Recruiter and matching |
| `Company` / `companies` | Recruiter workspace organization |
| `CompanyMembership` / `company_memberships` | User-to-company membership and permission role; unique pair |
| `Job` / `jobs` | Company-owned role, publication state, deadline and description |
| `JobRequiredSkill` / `job_required_skills` | Join between a role and canonical skills, with required-skill weight |
| `Application` / `applications` | Candidate profile to job application, with one candidate/job pair and current status |
| `ApplicationStageHistory` / `application_stage_history` | Append-only application stage transitions and actor/note |
| `Interview` / `interviews` | Application interview, scheduling details, response, attendance and cancellation fields |
| `InterviewAssignment` / `interview_assignments` | Join from interview to interviewer user, including assigning user |
| `InterviewEvaluation` / `interview_evaluations` | Interviewer evaluation; composite FK to the interview assignment |
| `OfferLetter` / `offer_letters` | One generated offer snapshot for an application and candidate-view timestamp |

The schema is normalized around identity, profile, company, job, application, interview and evaluation records. Join tables represent candidate skills, company memberships, required job skills, interviewer assignments; unique constraints prevent duplicate pairs. Foreign keys use restrictive deletion where history must be preserved and cascading only where dependent join records are safe to remove. Status/enum-like checks, duration/score bounds and unique indexes complement DTO/service validation.

Migration history in order:

1. `CandidateSchema1795973046000` — candidate profile, skill and CV metadata schema.
2. `CreateSharedUsers1795973047000` — shared user identities and legacy candidate identities.
3. `RecruiterPlatform1795973048000` — skills, companies/memberships, jobs, applications and stage history.
4. `InterviewEvaluation1795973049000` — interviews, assignments and evaluations.
5. `JobRequiredSkillImportance1795973050000` — importance/weight on required job skills.
6. `InterviewWorkflowOutcomes1795973051000` — candidate response, interviewer attendance metadata and cancellation reason. Legacy completed interviews retain their existing completed status; no fabricated attendance actor/time is written. Candidate and Interviewer pages label a completed row with pending outcome as “Not separately recorded (completed before attendance tracking)”.
7. `AccountApprovalAndOffers1795973052000` — account review fields and REJECTED status plus the offer_letters table. Rollback locks both users and offer_letters before its data-preservation check and refuses to remove populated workflow data.
8. `IndustrySkillCatalog1795973053000` — adds 22 curated canonical professional, programming, web, database, hospitality, healthcare, finance and retail skills to the existing `skills` table, using the existing normalized-name uniqueness and category columns. Rollback removes only its fixed IDs and refuses if candidate profiles or job requirements use them. This migration changes data only, not table structure.

The local `hireflow` database was checked read-only on 13 December 2026. It contained all nine migrations listed above, including `AccountApprovalAndOffers1795973052000`, `IndustrySkillCatalog1795973053000`, and `InterviewOffersNotifications1795973054000`. The database check opened a read-only transaction and did not modify records. This is an observation of the local database at that time, not a deployment guarantee. Before applying migrations elsewhere, inspect that environment's migration history, create and verify a backup, and use the explicit migration command only after approval. Do not enable TypeORM synchronization or run a seed to work around migration status.

Multi-record operations use transactions where consistency matters: candidate account/profile creation, company creation/membership, Admin approval/company membership, application status/history/offer generation, interview scheduling/assignment/application stage, and attendance. Repository queries are scoped by the authenticated user, assigned interviewer, candidate profile or company membership as applicable. PostgreSQL queries are parameterized.

## Validation and error behavior

The frontend provides form feedback, required fields and native length/type constraints. The backend independently validates DTOs with `class-validator`, global `ValidationPipe`, service-level state/date/ownership checks, and PostgreSQL checks. Relevant verified rules include:

- Name/email normalization, syntactically valid email domains, role selection, password length/byte bounds and unsupported extra fields. Email format is not email-ownership proof.
- Candidate profile/skill inputs and supported skill IDs are checked before persistence.
- Company name/description/location/website and job title/location/description/work mode/employment type/skills/deadline are validated. A deadline of today is valid; an earlier local calendar date is rejected.
- Duplicate applications, invalid application transitions, final application status changes, and deleting a role with application history are rejected.
- Interview start must be a valid future instant; same-day future start is valid. Duration is 15–240 minutes. Video requires a secure HTTPS link; on-site requires a location; assignments must reference active interviewer accounts and cannot conflict.
- Candidate decline requires a reason; availability stops changing once interview begins. Attendance is assignment-scoped and cannot be entered before start. Evaluations require assigned, attended, completed interviews, scores 1–5, and nonblank feedback no longer than 5000 characters.
- CV and avatar uploads are memory-filtered, bounded, extension/MIME/signature checked and stored in private local storage. CV upload accepts PDF, DOC and DOCX up to 5 MB. Skill extraction is text-based PDF/DOCX only; legacy DOC, scanned/encrypted, unsupported or unreadable files receive an explanatory response.
- The shared catalog groups Candidate and Recruiter choices by category. The catalog migration adds curated canonical skills. Recruiters can also select a valid non-catalog skill suggestion; it is normalized and saved into the existing `skills` table and linked through `job_required_skills` in the job save transaction.
- CV extraction is recruiter-triggered. HireFlow extracts PDF/DOCX text locally in a bounded worker, redacts common email, phone and URL patterns, and sends only capped extracted text to the configured AI provider. The AI output is validated against evidence from that text, normalized against the canonical catalog and deduplicated. Inferred skills can be displayed but do not contribute to matching. Candidate-confirmed profile skills do not contribute to the CV score. OCR, scanned/image-only PDFs, encrypted/unreadable documents and legacy DOC extraction are not supported.
- Offer acknowledgment checks candidate ownership in its update predicate; SQL sets the first view timestamp with `COALESCE` so later views do not overwrite it.

Nest exceptions become HTTP error responses; feature API helpers display server messages or a fallback. Request DTOs reject unrecognized properties rather than silently accepting them. Frontend validation improves usability but authorization and persistence rules remain backend responsibilities.

## CV extraction and skill matching

The existing score in `backend/src/recruiter/skill-similarity.ts` is a deterministic, explainable algorithm, not a trained model.

1. **Input:** job-required canonical skill IDs (including recruiter-selected non-catalog skills that were added to the shared `skills` table) and importance weights from `job_required_skills`, plus the candidate's authorized uploaded CV. Candidate profile skill selections are not score evidence.
2. **Text extraction:** PDF text operators and DOCX `word/document.xml` are processed locally in resource-bounded workers. OCR, scanned/image-only PDFs, encrypted or unreadable files and legacy DOC extraction are not supported.
3. **AI extraction:** on explicit recruiter request, HireFlow redacts common contact patterns and sends up to 20,000 characters of extracted text—not the original file or candidate profile—to the configured backend-only provider. The response is schema-checked, bounded, evidence-checked against the sent CV text, alias-normalized and deduplicated. Explicit and inferred classifications are retained; only explicit, evidence-supported skills qualify for the score.
4. **Matching:** job-required weights are integers from 1 to 3. For each unique required skill dimension, the job vector contains its weight and the CV vector contains that weight only when explicit CV evidence supports the canonical skill, otherwise zero. The deterministic weighted cosine score is `round(100 × (CV · job) / (||CV|| × ||job||))`, equivalent to `round(100 × sqrt(sum(matchedWeight²) / sum(allRequiredWeight²)))`. Scores are 0–100; no required skills returns `null`; no matching skills with requirements returns 0. Duplicate aliases collapse to one canonical dimension. The model never selects the percentage.
5. **Output:** recruiter CV analysis separates required, matched, missing/unverified and additional CV skills, with evidence and confidence. Confirmed profile skills remain a separate reference section and are excluded from the CV score.
6. **Evaluation:** unit tests cover deterministic scoring, weights, aliases, evidence validation, job-description suggestions, provider errors and profile-skill exclusion. There is no human-labeled accuracy benchmark, precision/recall evaluation or OCR capability. This is AI-assisted extraction with deterministic scoring, not an automated hiring decision.

## Data flow examples

**Apply:** Candidate form → `POST /api/candidate/jobs/:jobId/applications` → JWT/Candidate identity checks and DTO → candidate service validates published job/deadline/duplicate → TypeORM `Application` insert and initial `ApplicationStageHistory` insert in PostgreSQL → JSON result → application list/history reloads from API.

**Schedule:** Recruiter form → `POST /api/recruiter/companies/:companyId/applications/:applicationId/interviews` → JWT/RECRUITER guards, DTO and company membership → interview service locks eligible application, validates active assigned interviewers and conflicts, then saves `Interview`, `InterviewAssignment` rows and any application stage/history update in one transaction → returned interview and later candidate/interviewer/recruiter queries read the same records.

**Attendance/evaluation:** Interviewer card → attendance PATCH → JWT/INTERVIEWER guard and assignment check → transaction locks interview row and checks scheduled/start time → saves attendance outcome/recorder/time plus COMPLETED or NO_SHOW → evaluation POST later checks assignment and attended completion → inserts unique evaluation → recruiter and interviewer views query the evaluation.

**Offer:** Recruiter stage selector → application stage PATCH → membership and allowed transition check → one transaction saves `OFFERED`, stage history, an offer snapshot and notification. A unique application constraint prevents a duplicate offer. The later `HIRED` transition does not create another offer. The Candidate endpoint scopes reads and responses by the authenticated candidate; first-view acknowledgment records only that the letter was viewed. Candidate accept/reject responses, recruiter withdrawal and status history are implemented. The local database currently has no offer rows, so persisted offer lifecycle behavior was not exercised against existing records in this audit.

**CV review:** Recruiter page fetches company-owned applications → authorized CV stream or analysis endpoint checks recruiter membership, job company and application → private file is read and text extracted locally → the analysis endpoint sends bounded, redacted text to the configured provider → backend validates evidence, normalizes skills and calculates the deterministic CV-to-job score → recruiter page displays results without writing CV-derived skills into the candidate profile.

## File and deployment considerations

CVs and account avatars are stored on local disk in private folders configured by `CANDIDATE_CV_STORAGE_DIR` and the avatar storage configuration. The CV controller streams protected files; storage paths are not returned. Local disk works for a single local backend, but ephemeral host filesystems can lose uploads and multiple instances cannot share them. A deployment should migrate to private object storage (for example, S3-compatible storage) with short-lived authorized access or backend streaming, then test upload/download and access controls.

Expected deployment shape: static frontend (Vercel or equivalent), Nest backend (Render or equivalent), managed PostgreSQL (Neon or equivalent), and durable private object storage. Production requires separate secret environment configuration, exact CORS origin, HTTPS, network/database TLS as supported, explicit migration execution after backup, and a health/readiness check. This repository does not contain a deployed environment or CI/CD workflow. No production cost or availability has been verified.

## Verification and known limits

### Implementation status summary

| Area | Status | Implemented behavior | Verification and limitation |
|---|---|---|---|
| Candidate | Implemented | Profile, catalog skills, CV, job browsing/applications/history, interview calendar/response, offers | Backend unit tests/build; no full browser walkthrough in this pass |
| Recruiter | Implemented | Company-scoped sidebar, database-backed active roles/upcoming interviews/recent applications, applicant review, protected CV, skill match, interview schedule/history | Unit tests/build; live CV access and persistence not manually exercised |
| Interviewer | Implemented | Assigned-only Overview, My Interviews, Evaluations and History, Asia/Karachi daily count, attendance and evaluation gate | Service tests cover assignment/time/terminal rules; no browser walkthrough |
| Admin | Implemented | Interactive database counts, pending review queue, role/status/search/sort/paginated account directories, privacy-safe details, company member directory, controlled provisioning | Service tests and current local schema verified; approval/rejection writes were not performed during finalization |
| Authentication | Implemented | Shared identity, scrypt password hash, JWT, role guard, approval gate, public registration excludes Admin | Auth/controller/guard tests; email ownership verification and refresh tokens absent |
| CV management | Implemented; deployment storage warning | Private local upload, authenticated candidate/recruiter access, PDF/DOCX extraction with alias suggestions and evidence excerpts | Extraction tests and code review; no hosted storage, OCR or live cross-company test |
| Skill catalog/matching | Implemented | Shared canonical catalog grouped by category, weighted job requirements, AI suggestions from job descriptions, on-demand CV extraction with evidence validation, explicit CV-derived skills scored deterministically; profile-confirmed skills remain separate | Unit tests and current local schema verified; no labeled accuracy benchmark, OCR, or automated hiring decisions |
| Interviews | Implemented | Scheduling, response, attendance, no-show, evaluation, cancellation, terminal-state protection | Service tests and applied local interview migration; no end-to-end portal run |
| Offer letters | Implemented | Offer generation when an eligible application enters `OFFERED`, candidate-owned read and view acknowledgment, candidate response and recruiter tracking/withdrawal | Unit tests and schema inspection; current database has no offer rows, so live offer UI behavior was not confirmed |
| Notifications | Implemented | Persistent recipient-scoped notification records with read state, deduplication, polling, history and direct navigation | Unit tests and schema inspection; no authenticated browser notification walkthrough in this pass |
| Database | Current local schema verified | PostgreSQL/TypeORM entities, all nine migrations recorded, 19 public tables | Read-only transaction; aggregate integrity checks only; no writes or migration execution |
| Validation | Implemented across DTO/service/UI | Role, profile, job, dates, application state, interview, evaluation, CV, offer constraints | DTO and service tests plus frontend TypeScript build |
| Deployment readiness | Partial | Environment-based config and production builds | No hosting, CI/CD, managed storage or production environment deployed |

### Checks recorded for this implementation

The following automated checks were run on 13 December 2026:

```text
backend:  npm test -- --runInBand       PASS — 43 suites, 312 tests
backend:  npx nest build --path <isolated tsconfig> PASS — output outside repository
frontend: node --test <3 focused files> PASS — 15 tests
backend/frontend: npx tsc --noEmit      PASS — both projects
frontend:  npx vite build --outDir <external path> PASS — 1,618 modules
database: read-only PostgreSQL transaction PASS — hireflow, 9 migrations, 19 public tables
repository: git diff --check            PASS — existing recruiter.css CRLF warning only
```

The read-only database inspection found 34 users, 7 companies, 7 memberships, 12 jobs, 22 applications, 10 interviews, 11 assignments, 4 evaluations, 32 skills, 35 job-skill links, 7 notifications and 0 offers. It found no orphaned applications, memberships or interviewer assignments; two current `OFFERED`/`HIRED` applications have no offer record. Three completed interviews retain legacy `PENDING` attendance. These are read-only observations, not a migration or repair. Automated tests and builds do not prove each browser workflow. This environment's browser bridge could not activate the Chrome HireFlow tab, so no authenticated browser test is claimed. The user has previously reported manual testing; this report does not independently verify that activity. No live offer test was possible with zero offer records.

Known limitations include no refresh tokens or email ownership verification; no OCR or legacy DOC analysis; private CV/avatar files on local disk rather than durable shared object storage; in-app notification polling without email/push delivery; Orca conversations kept in session memory rather than HireFlow's database; no end-to-end browser automation suite; no production deployment or CI workflow; and no independent accuracy benchmark for AI extraction/matching. Historical `OFFERED`/`HIRED` applications without offer records are not automatically backfilled. These limits should be stated in the university report and viva.

## Manual verification checklist

1. Register a Candidate with a valid non-Gmail address; confirm the account/profile persists and login works.
2. Register Recruiter and Interviewer accounts; confirm both receive a pending message and cannot enter role routes until an Admin approves them.
3. Provision or sign in with the controlled Admin account; approve a Recruiter and verify exactly one company and OWNER membership are created. Reject another pending account and verify login is denied.
4. As Recruiter, publish a role with a deadline today, then verify yesterday is rejected. Check dashboard metrics/recent application rows reflect database records.
5. Apply as Candidate; verify Recruiter sees correct candidate/job, stage history, confirmed skill similarity and application record after refresh.
6. Upload a supported CV. As a company member, open it and analyze suggestions. As a different company member or unrelated account, verify CV access is denied. Confirm suggestions do not change candidate-confirmed skills.
7. Schedule a future interview later today and a future-day interview; verify a past time is rejected and interviewer conflicts are blocked. Confirm Candidate sees the same schedule and can respond before its start.
8. Before the start, verify attendance buttons cannot save; after the start, record attendance/no-show once. Confirm terminal states cannot be rescheduled/cancelled/reopened and evaluation is allowed only after attended completion.
9. Move an offered application to HIRED; verify one generated letter appears for the correct candidate, acknowledgment timestamp is persisted once, and repeat views do not create another offer.
10. Refresh and log out/in in each workspace; confirm records and statuses are still from PostgreSQL. Review canceled/history filters and responsive widths.

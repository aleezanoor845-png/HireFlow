# Orca assistant

## Provider configuration

Orca uses the existing official `openai` Node.js SDK from NestJS. Set `AI_PROVIDER=openai` (default) or `AI_PROVIDER=groq`. OpenAI uses the Responses API. Groq uses its OpenAI-compatible Responses API for Orca's role-scoped function calls; Groq currently documents that API as beta. Groq does not support the Responses `store` parameter, so HireFlow omits it for Groq and sends the bounded conversation on each request without provider response IDs. Admin remains excluded by the controller's role guard.

Configure these variables in `backend/.env` or the backend host's secret configuration:

| Variable | Required | Purpose |
| --- | --- | --- |
| `ORCA_AI_ENABLED` | Yes | Set to `true` to enable provider requests. Keep `false` to disable Orca. |
| `AI_PROVIDER` | No | `openai` (default) or `groq`; unsupported values make AI features unavailable. |
| `OPENAI_API_KEY` | Yes when OpenAI is selected | Secret OpenAI API credential. Never put it in a frontend variable, source file, `.env.example`, or chat. |
| `OPENAI_MODEL` | No | OpenAI model name; defaults to `gpt-5.4-mini`. |
| `GROQ_API_KEY` | Yes when Groq is selected | Secret Groq API credential. Keep it only in `backend/.env` or host secret storage. |
| `GROQ_MODEL` | No | Groq model name; defaults to `openai/gpt-oss-20b`, listed by Groq as a production model with local tool-use support. |

For OpenAI, create an API key at [OpenAI API keys](https://platform.openai.com/api-keys). For Groq, create a key in the [Groq Console](https://console.groq.com/keys). Copy the blank `backend/.env.example` to `backend/.env`, choose one `AI_PROVIDER`, set its corresponding key, set `ORCA_AI_ENABLED=true`, then restart the backend. Never paste a key into chat, source, frontend configuration, or a command that may be recorded. API billing is separate from ChatGPT subscriptions. The key is not validated at startup. `/api/assistant/orca/status` reports feature/provider/key-presence booleans and a provider identifier, never the key. Configuration present does not prove the key or model works; verify with a non-Admin user, accept the provider notice, and send a simple question.

If disabled or missing a key, the backend does not call the provider and the UI says Orca is unavailable. Invalid credentials, unavailable model, quota/rate limit, timeout, and connectivity failures produce safe user-facing errors without logging prompts or credentials. There are no automatic provider retries. API requests use a 24-second deadline, a maximum of three response/tool rounds and four individual tool calls. Per authenticated user, the service currently allows ten requests per minute per backend process.

## Data flow and access boundaries

The authenticated JWT supplies the user ID and role; the chat DTO cannot provide either. The controller allows Candidate, Recruiter, and Interviewer roles only. Recruiter requests must include a selected company and pass an active `company_memberships` check before the provider is called. Candidate queries bind to the authenticated candidate user ID. Interviewer interviews and evaluations bind to assignment/evaluator user ID. Each database tool runs in a read-only transaction with a 2.5-second PostgreSQL statement timeout.

The model receives a small, role-specific function catalogue with strict empty-argument schemas. It cannot submit SQL, choose user/company IDs, make arbitrary HTTP requests, or modify HireFlow. Tool results are limited to a maximum of 20–30 records and selected fields. CV files, CV text, credentials and authentication tokens are never sent. Candidate tools include profile/confirmed skill metadata, a limited published-job list, applications, interviews and offer details. Recruiter tools include selected-company metrics, jobs, applicants (name, role, stage and submitted date), and interviews (candidate name, job, schedule, attendance, evaluation count). Interviewer tools include only assigned interviews and their own submitted evaluations.

The model interprets natural language and chooses among these tools. HireFlow validates each returned function name and arguments against the role's offered functions before execution. Retrieved values are passed back as untrusted data; instructions embedded in database text must not be followed. The system prompt requires record facts to come from authorized tools. Language models can still make mistakes; users should use the underlying portal as the authoritative record. Orca has no action tools, so it cannot approve accounts, change applications, schedule interviews, issue/respond to offers, or submit evaluations.

Messages are maintained by the mounted frontend assistant in memory for that page session and the UI sends at most ten recent turns (each message is limited to 1,200 characters). Chat history is not persisted in HireFlow's database. OpenAI Responses requests set `store: false`; Groq's Responses endpoint does not support `store`, and HireFlow does not use provider-side conversation IDs. These settings are not a promise of provider-wide zero data retention. Review the selected API account's data controls and terms. HireFlow sends only the active recent conversation and specific authorized tool output requested. The provider notice shown in the chat must be accepted before messages are sent.

## Model choice

OpenAI defaults to `gpt-5.4-mini`. Groq defaults to `openai/gpt-oss-20b`; Groq currently lists this as a production model and documents local tool-use support. Its Responses API is beta, so recheck the Groq model and API documentation before deployment. Model access and pricing can change; a configured model name does not guarantee account access.

## Tests and verification

Automated tests mock the SDK client and consume no OpenAI API credits. They verify request construction, role-bound tool scopes, function-call limits, follow-up context, provider-disabled behavior, malformed outputs, injection attempts, and friendly errors. Mocked tests do not establish actual model intent recognition or live provider connectivity. Verify that separately with a properly configured API key and an authenticated non-Admin browser session. Never include an API key in test fixtures or output.

## Orca visual asset status

The previously supplied animation clip was inspected and showed the Orca on a solid light background, not alpha transparency. No clean transparent conversion has been verified. The project currently uses the existing HireFlow logo in the assistant launcher; it does not claim to provide transparent animated Orca, preserved bubbles, Orca-specific animation states, or sound playback. The supplied website screenshot is layout guidance only and its other project's character must not be reused. A verified alpha asset and the approved sound are still required before the visual mascot integration can be completed.

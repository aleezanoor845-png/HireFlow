# Shared user name validation contract

Candidate display names come from the shared authentication and user identity module. The candidate module does not own or duplicate that field.

When the shared user DTO and registration/profile flows are coordinated, validate the display name once at the shared API boundary:

- Require a trimmed, non-empty value and apply a documented maximum length (for example, 120 characters).
- Reject values containing no Unicode letters, number-only values, symbol-only values, and obvious placeholders such as `test`.
- Accept Unicode names with multiple words, accents, combining marks, apostrophes, and hyphens. Do not require an English-only alphabet, a first/last-name split, or a fixed word count.
- Reuse the same rule for registration and user profile updates, and return a field-level validation message.
- Keep the candidate display name sourced from the authenticated shared user; do not copy it into candidate-owned tables.

Coordinate the exact maximum length and placeholder policy with the authentication owner before changing the shared DTO or database constraints.

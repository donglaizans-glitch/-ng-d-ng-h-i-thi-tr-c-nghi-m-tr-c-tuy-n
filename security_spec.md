# Security Specification — Cloud Sync (Lữ đoàn 162 Quiz App)

## 1. Data Invariants
1. `app_config/admin_auth` only accepts `{ version: 'v1', salt, passwordHash, updatedAt }` where `salt` is a 32-char lowercase hex string, `passwordHash` is a 64-char lowercase hex SHA-256 digest, and `updatedAt == request.time`. Plaintext passwords are never stored.
2. `app_config/sheet_config` only accepts empty strings or valid `https://script.google.com/...` / `https://docs.google.com/spreadsheets/...` URLs (blocking `javascript:` / `data:` / arbitrary external origins), with `updatedAt == request.time`.
3. `app_config/question_bank` only accepts bounded lists (`<= 21` items), valid `weekId`, boolean `isDefault`, and `updatedAt == request.time`.
4. `submissions/{submissionId}` omits personal `phoneOrId` PII, enforces strict field types and bounds, requires `createdAt == request.time`, and forbids client overwrites/deletions (except verified admin email `donglaizans@gmail.com`).
5. All unknown paths are denied by the default catch-all rule.

## 2. Adversarial Payloads ("Dirty Dozen")
1. Shadow field on `app_config/admin_auth` (`{ ..., isSuperAdmin: true }`) -> DENIED
2. Plaintext short password stored in `passwordHash` (`"admin162"`) -> DENIED
3. Stale client timestamp (`updatedAt: "2020-01-01"`) -> DENIED
4. Reused salt on `app_config/admin_auth` update -> DENIED
5. `javascript:alert(1)` inside `gasWebAppUrl` -> DENIED
6. Arbitrary phishing URL inside `googleSheetUrl` -> DENIED
7. Unbounded `questions` array (500 items) in `app_config/question_bank` -> DENIED
8. Invalid question object type in `questions[0]` -> DENIED
9. Ghost field (`phoneOrId`) inside `submissions/{id}` -> DENIED
10. Oversized `fullName` (2KB string) in `submissions/{id}` -> DENIED
11. Negative score (`score: -10`) or forged score (`score: 999`) -> DENIED
12. Overwriting or deleting another participant's submission without verified admin -> DENIED

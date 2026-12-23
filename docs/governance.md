# EduSphere — Git, Course-Content & AI Prompt Governance

This document defines branch governance, database migration review, course/assessment versioning invariants, and versioned prompt rollback procedures for **EduSphere**.

---

## 1. Branch Strategy & Protected Branches

```text
feat/<scope>  ──(PR + checks + CODEOWNERS)──▶  dev  ──(release PR)──▶  main  ──▶  vX.Y.Z tag
```

- **`feat/*` / `fix/*`:** Short-lived branches for isolated changes with focused unit/integration tests.
- **`dev`:** Integration branch; requires passing typecheck, build, test suites, and AI evals before merge.
- **`main`:** Production-ready branch; protected against direct pushes, requires PR review from `CODEOWNERS`, and produces semantic release tags (`v1.0.0`).
- **Commit discipline:** Conventional commits (`feat(...)`, `fix(...)`, `chore(...)`, `docs(...)`); never commit `.env` files, real PII, or secrets.

---

## 2. Database Migration Review Process

All SQL changes live in `apps/api/db/migrations/` as numbered, transactional files (`001_...sql`, `002_...sql`, ...):

1. Migrations must be idempotent (`CREATE TABLE IF NOT EXISTS`, `CREATE INDEX IF NOT EXISTS`, `ON CONFLICT`).
2. Destructive drops or renames must follow **expand-and-contract** across separate releases.
3. Every migration PR must document rollback strategy, concurrency/locking impact, and index coverage.

---

## 3. Course-Content & Assessment Versioning Policy

- **Immutable assessment snapshots:** Publishing an assessment writes an immutable snapshot into `assessment_versions` (`version_number`, `snapshot_json`, `passing_score_percent`, `max_attempts`).
- **Attempt binding:** Every `assessment_attempts` row references `assessment_version_id` so historical learner scores remain reproducible even when authors revise future versions.
- **Audit trail:** Course publishes, grade adjustments, re-evaluations, certificate issuances/revocations, and HITL AI decisions append immutable records to `audit_events`.

---

## 4. Versioned Prompts & Rollback Procedure

Prompt templates are stored in `apps/api/src/modules/ai/promptRegistry.ts` as reviewed software artifacts—strictly separated from secrets and API keys.

Each entry records:
`{ id, version, owner, status ('approved' | 'deprecated' | 'draft'), changeRationale, maxTokens, temperature, template }`.

### Rolling Back a Prompt Version

If a newly approved prompt (e.g., `study-assistant@1.1.0`) exhibits regressions:

1. **Immediate runtime rollback (zero code change):** Set `AI_PROMPT_VERSION=1.0.0` in the environment config and restart `api`. `getPromptByVersion("study-assistant")` resolves the configured version.
2. **Permanent repo rollback:** Open a PR marking `1.1.0` as `deprecated` and restoring `1.0.0` to `approved`, then verify with `npm run eval:ai` and `npm test`.

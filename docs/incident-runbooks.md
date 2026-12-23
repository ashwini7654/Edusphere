# EduSphere — Incident Runbooks & Postmortem Template

This document provides actionable operational playbooks for core EduSphere production incidents and a standard postmortem template.

---

## 1. Incident Playbooks

### INC-01: AI Provider Outage / High Fallback Rate
- **Trigger / Detection:**
  - `GET /ready` reports `"status": "degraded"` or `"checks.ai": "disabled_degraded"`.
  - `edusphere_ai_fallbacks_total` (`503 AI_DISABLED`) or upstream provider timeout rate exceeds 5% over 5 minutes.
- **Impact:**
  - AI Study & Author Assistant (`/api/v1/ai/assist`) is unavailable.
  - Core LMS workflows (auth, catalog, lesson player, assessments, assignments, certificates) remain **100% operational**.
- **Immediate Mitigation:**
  1. Disable live AI calls cleanly by setting `AI_ENABLED=false` (or switch `AI_PROVIDER=mock` in sandboxed staging) and restarting `api` / `analytics`.
  2. If degradation started after a prompt change, roll back `AI_PROMPT_VERSION=1.0.0` (see [governance.md](./governance.md)).
- **Recovery & Verification:**
  1. Confirm `GET /api/v1/courses` and `GET /health` return `200`.
  2. Once upstream recovers, re-enable `AI_ENABLED=true`, verify `GET /ready` returns `"status": "ready"`, and run `infra/scripts/smoke-check.sh`.

---

### INC-02: Prompt-Injection / Rate-Limit Spike
- **Trigger / Detection:**
  - Spike in `edusphere_ai_rate_limited_total` (`429 RATE_LIMITED`) or `403 PROMPT_INJECTION_BLOCKED` responses in API logs (correlated via `X-Request-Id`).
- **Impact:**
  - Potential automated abuse or prompt-exfiltration probing against `/api/v1/ai/assist`.
- **Immediate Mitigation:**
  1. Verify guardrails (`apps/api/src/modules/ai/guardrails.ts`) are active and no raw prompts/PII appear in `/api/v1/metrics` or structured logs.
  2. Tighten `AI_RATE_LIMIT_MAX` / `AI_RATE_LIMIT_WINDOW_MS` environment variables if abuse persists from authenticated accounts or specific IPs.
  3. Inspect `audit_events` and `GET /api/v1/ai/approvals` to ensure no unauthorized consequential actions were proposed or approved.
- **Recovery & Verification:**
  1. Run `npm run eval:ai` to confirm injection refusal and redaction gates pass.

---

### INC-03: Payment Webhook Replay / Signature Failure
- **Trigger / Detection:**
  - Elevated `401 INVALID_WEBHOOK_SIGNATURE` responses on `POST /api/v1/integrations/payments/webhook`.
  - Duplicate `eventId` deliveries reported in payment provider dashboard.
- **Impact:**
  - Legitimate paid enrollments fail if webhook secret is out of sync; tampered requests are blocked.
- **Immediate Mitigation:**
  1. Confirm `INTEGRATION_WEBHOOK_SECRET` matches the payment provider's active signing secret; rotate if compromise is suspected.
  2. Verify idempotency store is deduplicating repeated `eventId` payloads (never double-enrolling learners).
  3. Replay missed legitimate webhook events after secret sync; confirm `enrollments` count per `(userId, courseId)` remains `1`.

---

### INC-04: Database / Migration Rollback & Backup Restore
- **Trigger / Detection:**
  - Failed SQL migration, data corruption, or `postgres` readiness probe failure.
- **Immediate Mitigation:**
  1. Stop write traffic (`api`, `worker`) before restoring state.
  2. Take an emergency snapshot if the DB is still reachable:
     ```bash
     ./infra/scripts/backup-db.sh ./backups
     ```
  3. Restore the last verified dump using checksum validation and the required safety flag:
     ```bash
     ./infra/scripts/restore-db.sh ./backups/edusphere_YYYYMMDD_HHMMSS.dump --confirm-restore
     ```
  4. For schema regressions, apply a forward expand-and-contract fix rather than destructive `DROP` statements.
- **Recovery & Verification:**
  1. Verify `pg_isready` and run `./infra/scripts/smoke-check.sh`.

---

## 2. Postmortem (RCA) Template

```markdown
# Incident Postmortem: <INC-XX Title>

- **Date / Duration:** YYYY-MM-DD HH:MM UTC – HH:MM UTC
- **Severity:** SEV-1 / SEV-2 / SEV-3
- **Author / Owner:** <Name>
- **Status:** Draft | Reviewed | Closed

## 1. Summary
Brief description of what happened, user impact, and how it was resolved.

## 2. Detection & Timeline (UTC)
- `HH:MM` — Alert fired / symptom observed
- `HH:MM` — Mitigation applied
- `HH:MM` — Service recovered and verified

## 3. Root Cause Analysis
Underlying technical or process cause (5 Whys).

## 4. What Went Well / What Could Be Improved
- **Went well:** e.g., `AI_ENABLED=false` isolated outage without breaking LMS flows.
- **Improve:** e.g., earlier alert threshold on fallback rate.

## 5. Action Items
| Action | Owner | Target Date | Tracking Link |
| :--- | :--- | :--- | :--- |
| Add regression test / tighten alert | ... | ... | ... |
```

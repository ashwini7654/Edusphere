## Summary
<!-- Describe what changed and why. Do not include assessment numbers in commit messages. -->

## Type of Change
- [ ] Feature
- [ ] Bug fix
- [ ] Database migration
- [ ] AI prompt / tool / agent change
- [ ] Documentation / infrastructure

## Functional, RBAC & Capstone Security Checklist
- [ ] No unauthorized lesson unlock (prerequisites & enrollment enforced server-side)
- [ ] No attempt limit bypass (`max_attempts`, deadlines, and idempotency enforced)
- [ ] No grade tampering (answer keys stripped, rubric bounds checked, audit trail preserved)
- [ ] No fake certificate issuance (server verifies completion + passing score)
- [ ] No secrets, API keys, or real PII committed

## Database Migration Review (if applicable)
- [ ] Migration SQL is idempotent (`IF NOT EXISTS` / `ON CONFLICT`)
- [ ] Rollback / expand-and-contract safety documented
- [ ] Appropriate indexes and `CHECK`/`UNIQUE` constraints included

## AI Prompt / Tool / Agent Change Review (if applicable)
- [ ] Prompt version bumped in `apps/api/src/modules/ai/promptRegistry.ts`
- [ ] `owner`, `status`, and `changeRationale` updated
- [ ] Regression risk, latency/cost impact, and safety guardrails reviewed
- [ ] Before/after example included below
- [ ] `npm run eval:ai` passes all golden thresholds

## Verification
- [ ] `npm run typecheck`
- [ ] `npm run build:api`
- [ ] `npm test`
- [ ] `npm run eval:ai`

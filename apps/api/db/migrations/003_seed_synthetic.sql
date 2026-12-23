-- ============================================================================
-- Migration 003: Synthetic Sandbox Seed Data (NO real PII or secrets)
-- Idempotent inserts using ON CONFLICT DO NOTHING
-- ============================================================================

-- Default synthetic tenant
INSERT INTO tenants (id, slug, name, is_active)
VALUES ('tenant-orion', 'orion-lms', 'Orion LMS Sandbox', TRUE)
ON CONFLICT (id) DO NOTHING;

-- Synthetic demo users across all 5 roles.
-- NOTE: password_hash values below are non-usable placeholders for SQL seed parity.
-- Real password hashes are generated at runtime via crypto.scryptSync.
INSERT INTO users (id, tenant_id, email, password_hash, display_name, role, bio, timezone)
VALUES
  ('usr-learner-1', 'tenant-orion', 'learner@edusphere.local', 'SEED_PLACEHOLDER_RESET_ON_BOOT', 'Maya Lin', 'learner', 'Software engineer studying distributed systems.', 'UTC'),
  ('usr-instructor-1', 'tenant-orion', 'instructor@edusphere.local', 'SEED_PLACEHOLDER_RESET_ON_BOOT', 'Dr. Daniel Okafor', 'instructor', 'Lead instructor for Cloud Architecture cohorts.', 'America/New_York'),
  ('usr-author-1', 'tenant-orion', 'author@edusphere.local', 'SEED_PLACEHOLDER_RESET_ON_BOOT', 'Priya Nair', 'course_author', 'Curriculum architect for technical tracks.', 'Asia/Kolkata'),
  ('usr-assessor-1', 'tenant-orion', 'assessor@edusphere.local', 'SEED_PLACEHOLDER_RESET_ON_BOOT', 'Tomasz Nowak', 'assessor', 'Technical assessor for rubric calibration.', 'Europe/Warsaw'),
  ('usr-admin-1', 'tenant-orion', 'admin@edusphere.local', 'SEED_PLACEHOLDER_RESET_ON_BOOT', 'Claire Bennett', 'admin', 'Platform administrator.', 'UTC')
ON CONFLICT (id) DO NOTHING;

-- Courses
INSERT INTO courses (id, tenant_id, code, title, category, difficulty, instructor_id, status, is_published, version, duration_hours, summary, prerequisite_course_ids)
VALUES
  ('cloud-foundations', 'tenant-orion', 'CLD-101', 'Cloud Architecture Foundations', 'Cloud & Infrastructure', 'Beginner', 'usr-instructor-1', 'published', TRUE, 1, 14, 'Core principles of stateless services, safe schema evolution, health probes, and graceful degradation.', '{}'),
  ('appsec-essentials', 'tenant-orion', 'SEC-204', 'Application Security & RBAC', 'Security', 'Intermediate', 'usr-instructor-1', 'published', TRUE, 1, 18, 'Server-side authorization, attempt-limit integrity, audit logging, and safe CSV/RAG boundaries.', '{cloud-foundations}')
ON CONFLICT (id) DO NOTHING;

-- Topics
INSERT INTO topics (id, tenant_id, course_id, title, description, sort_order)
VALUES
  ('cld-topic-1', 'tenant-orion', 'cloud-foundations', 'Core Architecture Principles', 'Design goals for reliability and scaling.', 1),
  ('cld-topic-2', 'tenant-orion', 'cloud-foundations', 'Observability & Resilience', 'Timeouts, probes, and graceful degradation.', 2),
  ('sec-topic-1', 'tenant-orion', 'appsec-essentials', 'Trust Boundaries & Authorization', 'Server-side policy enforcement.', 1)
ON CONFLICT (id) DO NOTHING;

-- Lessons
INSERT INTO lessons (id, tenant_id, topic_id, course_id, title, lesson_type, duration_minutes, summary, sort_order, is_published, version)
VALUES
  ('cld-l1', 'tenant-orion', 'cld-topic-1', 'cloud-foundations', 'Stateless Services & Horizontal Scaling', 'reading', 20, 'Externalizing session state for predictable autoscaling.', 1, TRUE, 1),
  ('cld-l2', 'tenant-orion', 'cld-topic-1', 'cloud-foundations', 'Zero-Downtime Releases & Rollbacks', 'video', 25, 'Expand-and-contract migrations and canary rollouts.', 2, TRUE, 1),
  ('cld-l3', 'tenant-orion', 'cld-topic-2', 'cloud-foundations', 'Graceful Degradation & Timeouts', 'lab', 35, 'Applying deadlines and fallbacks when downstream AI fails.', 1, TRUE, 1),
  ('sec-l1', 'tenant-orion', 'sec-topic-1', 'appsec-essentials', 'Server-Side Policy Enforcement', 'reading', 25, 'Enforcing RBAC and prerequisites inside API transactions.', 1, TRUE, 1)
ON CONFLICT (id) DO NOTHING;

-- Lesson prerequisites
INSERT INTO lesson_prerequisites (lesson_id, prerequisite_lesson_id)
VALUES
  ('cld-l2', 'cld-l1'),
  ('cld-l3', 'cld-l2')
ON CONFLICT (lesson_id, prerequisite_lesson_id) DO NOTHING;

-- Assessment & immutable snapshot version
INSERT INTO assessments (id, tenant_id, course_id, title, description, duration_minutes, max_attempts, passing_score_percent, current_version)
VALUES
  ('cld-quiz-1', 'tenant-orion', 'cloud-foundations', 'Module 1 Readiness Check', 'Timed MCQ check covering stateless services and safe rollouts.', 15, 2, 70, 1)
ON CONFLICT (id) DO NOTHING;

INSERT INTO assessment_versions (id, assessment_id, version_number, snapshot_json, passing_score_percent, max_attempts, created_by)
VALUES
  ('cld-quiz-1-v1', 'cld-quiz-1', 1, '{"title":"Module 1 Readiness Check","questionCount":3}'::jsonb, 70, 2, 'usr-author-1')
ON CONFLICT (id) DO NOTHING;

-- Sample AI document metadata (chunks generated via ingestion helper)
INSERT INTO ai_documents (id, tenant_id, source_type, source_id, course_id, title, access_scope, allowed_roles, content_hash, version)
VALUES
  ('doc-cld-l1', 'tenant-orion', 'lesson', 'cld-l1', 'cloud-foundations', 'Stateless Services & Horizontal Scaling', 'enrolled', '{learner,instructor,course_author,assessor,admin}', 'seed-hash-cld-l1-v1', 1),
  ('doc-author-rubric', 'tenant-orion', 'policy', 'author-guide-1', NULL, 'Internal Authoring Calibration Guide', 'author_only', '{course_author,instructor,admin}', 'seed-hash-author-v1', 1)
ON CONFLICT (id) DO NOTHING;

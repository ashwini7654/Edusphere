-- ============================================================================
-- Migration 001: Core EduSphere (Orion LMS) Relational Schema
-- Idempotent PostgreSQL DDL with multi-tenant isolation, constraints & indexes
-- ============================================================================

-- 1. Tenants (multi-tenant isolation baseline)
CREATE TABLE IF NOT EXISTS tenants (
  id          TEXT PRIMARY KEY,
  slug        TEXT NOT NULL UNIQUE,
  name        TEXT NOT NULL,
  is_active   BOOLEAN NOT NULL DEFAULT TRUE,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Users & RBAC
CREATE TABLE IF NOT EXISTS users (
  id                  TEXT PRIMARY KEY,
  tenant_id           TEXT NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
  email               TEXT NOT NULL,
  password_hash       TEXT NOT NULL,
  display_name        TEXT NOT NULL,
  role                TEXT NOT NULL CHECK (role IN ('learner', 'instructor', 'course_author', 'assessor', 'admin')),
  bio                 TEXT NOT NULL DEFAULT '',
  timezone            TEXT NOT NULL DEFAULT 'UTC',
  notification_prefs  JSONB NOT NULL DEFAULT '{"deadlines":true,"grades":true,"certificates":true,"announcements":false}'::jsonb,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_users_tenant_email UNIQUE (tenant_id, email)
);

CREATE INDEX IF NOT EXISTS idx_users_tenant_role ON users(tenant_id, role);

-- 3. Refresh Tokens (hashed token storage + rotation / revocation tracking)
CREATE TABLE IF NOT EXISTS refresh_tokens (
  jti              TEXT PRIMARY KEY,
  user_id          TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  tenant_id        TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  token_hash       TEXT NOT NULL UNIQUE,
  expires_at       TIMESTAMPTZ NOT NULL,
  revoked_at       TIMESTAMPTZ,
  replaced_by_jti  TEXT REFERENCES refresh_tokens(jti) ON DELETE SET NULL,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_refresh_tokens_user_active
  ON refresh_tokens(user_id, expires_at)
  WHERE revoked_at IS NULL;

-- 4. Courses, Topics & Lessons
CREATE TABLE IF NOT EXISTS courses (
  id                       TEXT PRIMARY KEY,
  tenant_id                TEXT NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
  code                     TEXT NOT NULL,
  title                    TEXT NOT NULL,
  category                 TEXT NOT NULL,
  difficulty               TEXT NOT NULL CHECK (difficulty IN ('Beginner', 'Intermediate', 'Advanced')),
  instructor_id            TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  status                   TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published')),
  is_published             BOOLEAN NOT NULL DEFAULT FALSE,
  version                  INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1),
  duration_hours           INTEGER NOT NULL CHECK (duration_hours >= 1 AND duration_hours <= 500),
  summary                  TEXT NOT NULL,
  prerequisite_course_ids  TEXT[] NOT NULL DEFAULT '{}',
  created_at               TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at               TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_courses_tenant_code UNIQUE (tenant_id, code)
);

CREATE INDEX IF NOT EXISTS idx_courses_tenant_status ON courses(tenant_id, status);
CREATE INDEX IF NOT EXISTS idx_courses_category_difficulty ON courses(tenant_id, category, difficulty);

CREATE TABLE IF NOT EXISTS topics (
  id           TEXT PRIMARY KEY,
  tenant_id    TEXT NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
  course_id    TEXT NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  title        TEXT NOT NULL,
  description  TEXT NOT NULL DEFAULT '',
  sort_order   INTEGER NOT NULL CHECK (sort_order >= 1),
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_topics_course_order UNIQUE (course_id, sort_order)
);

CREATE TABLE IF NOT EXISTS lessons (
  id                TEXT PRIMARY KEY,
  tenant_id         TEXT NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
  topic_id          TEXT NOT NULL REFERENCES topics(id) ON DELETE CASCADE,
  course_id         TEXT NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  title             TEXT NOT NULL,
  lesson_type       TEXT NOT NULL CHECK (lesson_type IN ('reading', 'video', 'lab')),
  duration_minutes  INTEGER NOT NULL CHECK (duration_minutes >= 1 AND duration_minutes <= 480),
  summary           TEXT NOT NULL,
  content_blocks    JSONB NOT NULL DEFAULT '[]'::jsonb,
  key_takeaways     JSONB NOT NULL DEFAULT '[]'::jsonb,
  sort_order        INTEGER NOT NULL CHECK (sort_order >= 1),
  is_published      BOOLEAN NOT NULL DEFAULT FALSE,
  version           INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1),
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_lessons_topic_order UNIQUE (topic_id, sort_order)
);

CREATE INDEX IF NOT EXISTS idx_lessons_course_published ON lessons(course_id, is_published);

-- Self-referencing lesson prerequisite graph.
-- Cycle prevention note: Application service validates DAG acyclicity (DFS/topological check)
-- inside a transaction before inserting rows into lesson_prerequisites.
CREATE TABLE IF NOT EXISTS lesson_prerequisites (
  lesson_id               TEXT NOT NULL REFERENCES lessons(id) ON DELETE CASCADE,
  prerequisite_lesson_id  TEXT NOT NULL REFERENCES lessons(id) ON DELETE CASCADE,
  created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (lesson_id, prerequisite_lesson_id),
  CONSTRAINT chk_no_self_prerequisite CHECK (lesson_id <> prerequisite_lesson_id)
);

-- 5. Enrollments & Lesson Progress
CREATE TABLE IF NOT EXISTS enrollments (
  id           TEXT PRIMARY KEY,
  tenant_id    TEXT NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
  user_id      TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  course_id    TEXT NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  status       TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'completed', 'withdrawn')),
  enrolled_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_enrollments_tenant_user_course UNIQUE (tenant_id, user_id, course_id)
);

CREATE INDEX IF NOT EXISTS idx_enrollments_user ON enrollments(tenant_id, user_id);
CREATE INDEX IF NOT EXISTS idx_enrollments_course ON enrollments(tenant_id, course_id);

CREATE TABLE IF NOT EXISTS lesson_progress (
  id             TEXT PRIMARY KEY,
  tenant_id      TEXT NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
  enrollment_id  TEXT NOT NULL REFERENCES enrollments(id) ON DELETE CASCADE,
  user_id        TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  course_id      TEXT NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  lesson_id      TEXT NOT NULL REFERENCES lessons(id) ON DELETE CASCADE,
  completed_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_progress_enrollment_lesson UNIQUE (enrollment_id, lesson_id)
);

CREATE INDEX IF NOT EXISTS idx_lesson_progress_user_course ON lesson_progress(user_id, course_id);

-- 6. Assessments, Immutable Versions, Questions & Attempts
CREATE TABLE IF NOT EXISTS assessments (
  id                     TEXT PRIMARY KEY,
  tenant_id              TEXT NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
  course_id              TEXT NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  title                  TEXT NOT NULL,
  description            TEXT NOT NULL DEFAULT '',
  duration_minutes       INTEGER NOT NULL CHECK (duration_minutes >= 1 AND duration_minutes <= 360),
  max_attempts           INTEGER NOT NULL CHECK (max_attempts >= 1 AND max_attempts <= 10),
  passing_score_percent  INTEGER NOT NULL CHECK (passing_score_percent >= 0 AND passing_score_percent <= 100),
  current_version        INTEGER NOT NULL DEFAULT 1 CHECK (current_version >= 1),
  created_at             TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at             TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Immutable versioned snapshot captured at publish time so past grades never drift.
CREATE TABLE IF NOT EXISTS assessment_versions (
  id                     TEXT PRIMARY KEY,
  assessment_id          TEXT NOT NULL REFERENCES assessments(id) ON DELETE CASCADE,
  version_number         INTEGER NOT NULL CHECK (version_number >= 1),
  snapshot_json          JSONB NOT NULL,
  passing_score_percent  INTEGER NOT NULL CHECK (passing_score_percent >= 0 AND passing_score_percent <= 100),
  max_attempts           INTEGER NOT NULL CHECK (max_attempts >= 1 AND max_attempts <= 10),
  created_by             TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at             TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_assessment_version UNIQUE (assessment_id, version_number)
);

CREATE TABLE IF NOT EXISTS assessment_questions (
  id                 TEXT PRIMARY KEY,
  assessment_id      TEXT NOT NULL REFERENCES assessments(id) ON DELETE CASCADE,
  prompt             TEXT NOT NULL,
  section_ref        TEXT NOT NULL DEFAULT '',
  options_json       JSONB NOT NULL,
  correct_option_id  TEXT NOT NULL, -- Server-only: never serialized to learner DTOs
  sort_order         INTEGER NOT NULL CHECK (sort_order >= 1),
  created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS assessment_attempts (
  id                     TEXT PRIMARY KEY,
  tenant_id              TEXT NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
  assessment_id          TEXT NOT NULL REFERENCES assessments(id) ON DELETE CASCADE,
  assessment_version_id  TEXT REFERENCES assessment_versions(id) ON DELETE RESTRICT,
  course_id              TEXT NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  user_id                TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  attempt_number         INTEGER NOT NULL CHECK (attempt_number >= 1),
  status                 TEXT NOT NULL DEFAULT 'in_progress' CHECK (status IN ('in_progress', 'submitted')),
  started_at             TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at             TIMESTAMPTZ NOT NULL,
  submitted_at           TIMESTAMPTZ,
  answers_json           JSONB,
  answered_count         INTEGER CHECK (answered_count IS NULL OR answered_count >= 0),
  total_questions        INTEGER NOT NULL CHECK (total_questions >= 0),
  score_percent          INTEGER CHECK (score_percent IS NULL OR (score_percent >= 0 AND score_percent <= 100)),
  passed                 BOOLEAN,
  receipt_id             TEXT UNIQUE,
  CONSTRAINT uq_assessment_user_attempt_num UNIQUE (assessment_id, user_id, attempt_number)
);

CREATE INDEX IF NOT EXISTS idx_attempts_assessment_user ON assessment_attempts(assessment_id, user_id);

-- 7. Assignments, Submissions & Rubric Scores
CREATE TABLE IF NOT EXISTS assignments (
  id                  TEXT PRIMARY KEY,
  tenant_id           TEXT NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
  course_id           TEXT NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  title               TEXT NOT NULL,
  description         TEXT NOT NULL,
  due_date            TIMESTAMPTZ NOT NULL,
  max_points          INTEGER NOT NULL CHECK (max_points >= 1 AND max_points <= 1000),
  allowed_file_types  TEXT[] NOT NULL DEFAULT '{.pdf,.docx,.md,.txt,.zip}',
  max_file_size_mb    NUMERIC(6,2) NOT NULL DEFAULT 25 CHECK (max_file_size_mb > 0 AND max_file_size_mb <= 100),
  rubric_json         JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS assignment_submissions (
  id               TEXT PRIMARY KEY,
  tenant_id        TEXT NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
  assignment_id    TEXT NOT NULL REFERENCES assignments(id) ON DELETE CASCADE,
  course_id        TEXT NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  user_id          TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  submission_text  TEXT NOT NULL,
  file_name        TEXT NOT NULL,
  file_type        TEXT NOT NULL,
  file_size_mb     NUMERIC(6,2) NOT NULL CHECK (file_size_mb > 0 AND file_size_mb <= 100),
  status           TEXT NOT NULL DEFAULT 'submitted' CHECK (status IN ('draft', 'submitted', 'graded', 'needs_revision')),
  total_score      NUMERIC(6,2) CHECK (total_score IS NULL OR total_score >= 0),
  feedback         TEXT,
  graded_by        TEXT REFERENCES users(id) ON DELETE SET NULL,
  submitted_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  graded_at        TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_submissions_queue ON assignment_submissions(tenant_id, status, submitted_at DESC);

CREATE TABLE IF NOT EXISTS rubric_scores (
  id              TEXT PRIMARY KEY,
  submission_id   TEXT NOT NULL REFERENCES assignment_submissions(id) ON DELETE CASCADE,
  criterion_id    TEXT NOT NULL,
  points_awarded  NUMERIC(6,2) NOT NULL CHECK (points_awarded >= 0),
  max_points      NUMERIC(6,2) NOT NULL CHECK (max_points > 0),
  comment         TEXT,
  graded_by       TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_rubric_points_bounded CHECK (points_awarded <= max_points),
  CONSTRAINT uq_rubric_submission_criterion UNIQUE (submission_id, criterion_id)
);

-- 8. Certificates
CREATE TABLE IF NOT EXISTS certificates (
  id                 TEXT PRIMARY KEY,
  tenant_id          TEXT NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
  user_id            TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  course_id          TEXT NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  course_code        TEXT NOT NULL,
  course_title       TEXT NOT NULL,
  learner_name       TEXT NOT NULL,
  verification_code  TEXT NOT NULL UNIQUE,
  score_percent      INTEGER NOT NULL CHECK (score_percent >= 0 AND score_percent <= 100),
  status             TEXT NOT NULL DEFAULT 'issued' CHECK (status IN ('issued', 'revoked')),
  issued_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  revoked_at         TIMESTAMPTZ,
  CONSTRAINT uq_certificates_user_course UNIQUE (user_id, course_id)
);

CREATE INDEX IF NOT EXISTS idx_certificates_tenant_user ON certificates(tenant_id, user_id);

-- 9. Notifications
CREATE TABLE IF NOT EXISTS notifications (
  id          TEXT PRIMARY KEY,
  tenant_id   TEXT NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
  user_id     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type        TEXT NOT NULL CHECK (type IN ('deadline', 'grade_posted', 'certificate_issued', 'enrollment', 'system')),
  title       TEXT NOT NULL,
  message     TEXT NOT NULL,
  link        TEXT,
  is_read     BOOLEAN NOT NULL DEFAULT FALSE,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_notifications_user_unread
  ON notifications(user_id, created_at DESC)
  WHERE is_read = FALSE;

-- 10. Append-Only Audit Events (grades, certificates, role changes, security events)
CREATE TABLE IF NOT EXISTS audit_events (
  id           TEXT PRIMARY KEY,
  tenant_id    TEXT NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
  actor_id     TEXT REFERENCES users(id) ON DELETE SET NULL,
  actor_role   TEXT,
  action       TEXT NOT NULL,
  entity_type  TEXT NOT NULL,
  entity_id    TEXT NOT NULL,
  request_id   TEXT,
  metadata     JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_audit_events_tenant_entity
  ON audit_events(tenant_id, entity_type, entity_id, created_at DESC);

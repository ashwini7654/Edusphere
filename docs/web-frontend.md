# EduSphere (Orion LMS) — Web Frontend Guide (`apps/web`)

This document describes the Next.js App Router frontend implemented under `apps/web/`, including routes, component boundaries, state and validation choices, the AI Study & Author Assistant UX extension, and test/build commands.

> **Sandbox Notice:** Until `apps/api` endpoints are implemented, the UI reads synthetic data via the typed mock fallback in `src/lib/api.ts`. Every screen displays a clear **Demo / Sandbox** indicator, and security-sensitive rules (prerequisite locks, RBAC, attempt caps, grading, and certificate issuance) are documented as **visual-only in the browser** and must be enforced authoritatively in `apps/api`.

---

## 1. Routes

| Route | Component | Purpose | Access Preview Roles |
| :--- | :--- | :--- | :--- |
| `/` | `src/app/page.tsx` | Welcome hub with quick links into core workspaces | All |
| `/dashboard` | `DashboardView` | Enrolled courses, progress bars, upcoming deadlines, recent grades, earned certificates summary | All |
| `/courses` | `CourseCatalogView` | Search, category/difficulty filter, prerequisite badges, demo enroll action | Learner, Instructor, Course Author, Admin |
| `/courses/[courseId]/lessons/[lessonId]` | `LessonPlayerView` | Topic/lesson sidebar with locked/unlocked visual states, video/reading placeholder, mark-complete control, prev/next nav | Learner, Instructor |
| `/courses/[courseId]/assessments/[assessmentId]` | `AssessmentRunnerView` | MCQ runner, countdown timer, attempt counter, submit confirmation modal, safe score/receipt summary (no answer keys) | Learner, Assessor |
| `/courses/[courseId]/assignments/[assignmentId]` | `AssignmentSubmissionView` | Rubric preview table, Zod-validated submission text & file metadata form, status badge | Learner, Assessor |
| `/author/courses` | `AuthorBuilderView` | Course → topic → lesson hierarchy, prerequisite tags, draft/publish toggle, Add Lesson & Add Assessment modals (Zod) | Course Author, Instructor, Admin (role-gated UI) |
| `/admin/reports` | `AdminReportsView` | Cohort completion cards, pending submissions queue, at-risk learner table with risk filter, certificate eligibility overview | Assessor, Instructor, Admin (role-gated UI) |

---

## 2. Component & Module Boundaries

```text
apps/web/src/
├── app/                      # Next.js App Router thin page wrappers + layout
├── components/
│   ├── AppContext.tsx        # Client state store (role, enrollments, completions, attempts, authoring, AI toggles)
│   ├── AppShell.tsx          # Sticky top nav, role switcher, collapsible sidebar, mobile drawer, skip link
│   ├── AiAssistantPanel.tsx  # Contextual Study & Author Assistant slide-over panel
│   ├── ui/States.tsx         # DemoBanner, LoadingSkeleton, EmptyState, ErrorBanner, StatusBadge, ProgressBar, RoleGateNotice, Modal
│   └── views/                # Modular feature views (Dashboard, Catalog, Lesson Player, Assessment, Assignment, Author, Admin)
├── lib/
│   ├── api.ts                # Typed API client + NEXT_PUBLIC_USE_LIVE_API switch + mock fallback & AI streaming simulator
│   ├── mockData.ts           # Synthetic EdTech seed data (explicitly fictional)
│   └── validation.ts         # Zod schemas & field error extraction helpers
├── types/
│   └── lms.ts                # Shared TypeScript domain interfaces
└── __tests__/                # Vitest + React Testing Library test suites
```

---

## 3. State, Validation & Security Boundaries

- **State Management:** `AppProvider` (`src/components/AppContext.tsx`) holds client-side demo state (active role, enrolled courses, lesson completion flags, assessment attempt summaries, assignment submissions, authored lessons/assessments, and AI controls). No secrets, JWTs, or answer keys are persisted to `localStorage`.
- **Client-Side Validation:** All forms use **Zod** schemas in `src/lib/validation.ts`:
  - `assignmentSubmissionSchema` (summary length, allowed file extensions, MIME type, file size cap `<= 25 MB`).
  - `addLessonSchema` (topic, title, type, duration `5..240`, summary, optional prerequisite).
  - `addAssessmentSchema` (title, description, duration `5..180`, max attempts `1..5`, pass threshold `50..100%`).
  - `aiCorrectionSchema` (user-submitted AI correction note).
- **Authoritative Backend Rule:** Frontend role switching, locked lesson indicators, attempt counters, and demo scoring are UX conveniences only. Production integrity must be enforced by `apps/api`.
- **API Integration Switch:** Set `NEXT_PUBLIC_USE_LIVE_API=true` and `NEXT_PUBLIC_API_URL=http://localhost:4000` when wiring `fetchApiWithFallback` to Express.

---

## 4. AI Study & Author Assistant UX (`AiAssistantPanel.tsx`)

Available globally from the top bar and context-seeded from the **Dashboard**, **Lesson Player**, and **Course Builder**:

- **Progressive streaming simulation:** Emits chunks progressively when `AI_PROVIDER=mock` (default).
- **Cancellation:** Wired to `AbortController`; clicking **Cancel** aborts the active stream immediately and marks the message stopped.
- **Error & Retry:** Toggling **Simulate outage** surfaces a clear error alert with a **Retry** button.
- **Grounded citations:** Displays source references (`lessonTitle` + `section`) underneath completed answers.
- **Feedback & Correction:** Thumbs up / thumbs down buttons plus a Zod-validated inline correction input per response.
- **Graceful degradation:** Disabling **AI Enabled** or encountering an outage keeps all core LMS workflows 100% usable.

---

## 5. Setup, Tests & Build Commands

From the repository root (`E:\Assesment\05_Edusphere`):

```bash
# Install dependencies
npm install

# Run development server (http://localhost:3000)
npm run dev:web

# Typecheck
npm run typecheck

# Run frontend tests (Vitest + React Testing Library)
npm test --workspace=@edusphere/web

# Production build
npm run build:web
```

Test suites cover:
- `catalog-and-navigation.test.tsx`: Dashboard rendering, catalog search/filter/empty state/enrollment, role-adaptive sidebar navigation.
- `forms-validation.test.tsx`: Assignment submission & Course Builder modal Zod validation (invalid and valid paths).
- `boundaries-and-roles.test.tsx`: Locked lesson UI + disabled completion, role-gated `/author/courses` & `/admin/reports`, assessment runner safe receipt without answer keys.
- `ai-assistant.test.tsx`: Progressive streaming with citations, feedback/corrections, `AbortController` cancellation, simulated outage + retry, and graceful degradation when disabled.

import type {
  AssignmentSubmission,
  AtRiskLearnerRow,
  CertificateEligibilityRow,
  CohortReport,
  Course,
  EarnedCertificate,
  PendingSubmissionRow,
  RecentGrade,
} from "@/types/lms";

/**
 * Synthetic demo/sandbox data for EduSphere (Orion LMS).
 * All identifiers, learner labels, deadlines, and metrics are fictional.
 */
export const DEMO_DATA_NOTICE =
  "Demo / Sandbox Data — connected to local mock API fallback until apps/api is wired.";

export const INITIAL_COURSES: Course[] = [
  {
    id: "cloud-foundations",
    code: "CLD-101",
    title: "Cloud Architecture Foundations",
    category: "Cloud & Infrastructure",
    difficulty: "Beginner",
    instructorName: "Dr. Maya Patel (Demo)",
    status: "published",
    durationHours: 14,
    enrolledCount: 184,
    summary:
      "Core concepts of resilient cloud design, compute isolation, stateless services, and observability patterns.",
    prerequisiteCourseIds: [],
    topics: [
      {
        id: "cld-topic-1",
        courseId: "cloud-foundations",
        title: "Topic 1: Core Architecture Principles",
        order: 1,
        description:
          "Design goals for reliability, horizontal scaling, and failure isolation.",
        lessons: [
          {
            id: "cld-l1",
            topicId: "cld-topic-1",
            title: "Stateless Services & Horizontal Scaling",
            type: "reading",
            durationMinutes: 20,
            summary:
              "Why externalizing session state unlocks predictable autoscaling and rolling deployments.",
            content: [
              "Modern web tiers separate compute from durable state. By storing sessions and queues in dedicated services such as Redis and PostgreSQL, any replica can serve any incoming request.",
              "Horizontal scaling replaces risky vertical upgrades with small, repeatable instances behind a load balancer. Health probes (/health and /ready) prevent traffic from routing to initializing nodes.",
              "In EduSphere, the Express API stays stateless while BullMQ handles asynchronous CSV imports, embedding jobs, and cohort analytics refreshes.",
            ],
            keyTakeaways: [
              "Keep request handlers stateless and store durable state in PostgreSQL or Redis.",
              "Differentiate liveness (/health) from dependency readiness (/ready).",
              "Design background jobs to be idempotent so safe retries never duplicate writes.",
            ],
            prerequisiteLessonIds: [],
          },
          {
            id: "cld-l2",
            topicId: "cld-topic-1",
            title: "Zero-Downtime Releases & Rollbacks",
            type: "video",
            durationMinutes: 25,
            summary:
              "Walkthrough of blue/green deployments, backward-compatible migrations, and safe canary rollouts.",
            content: [
              "Safe schema evolution uses the expand-and-contract pattern: add nullable columns first, deploy dual-read application code, backfill records, then enforce constraints in a follow-up migration.",
              "Never couple destructive database drops with the first deploy of new application logic.",
            ],
            keyTakeaways: [
              "Use expand-and-contract migrations for zero-downtime releases.",
              "Keep rollback steps rehearsed and observable via error-rate alerts.",
            ],
            prerequisiteLessonIds: ["cld-l1"],
          },
        ],
      },
      {
        id: "cld-topic-2",
        courseId: "cloud-foundations",
        title: "Topic 2: Observability & Resilience",
        order: 2,
        description:
          "Structured logging, timeouts, circuit breakers, and graceful degradation.",
        lessons: [
          {
            id: "cld-l3",
            topicId: "cld-topic-2",
            title: "Graceful Degradation & Timeouts",
            type: "lab",
            durationMinutes: 35,
            summary:
              "Hands-on design exercise applying request deadlines and fallbacks when downstream AI or analytics services fail.",
            content: [
              "Optional capabilities such as study assistants or recommendation widgets should never block core learning or grading workflows.",
              "Wrap optional HTTP calls with AbortController deadlines, clear retry policies, and explicit user-facing fallback states.",
            ],
            keyTakeaways: [
              "Set bounded timeouts on every upstream call.",
              "Isolate optional AI features so outages leave core LMS workflows intact.",
            ],
            prerequisiteLessonIds: ["cld-l2"],
          },
        ],
      },
    ],
    assessments: [
      {
        id: "cld-quiz-1",
        courseId: "cloud-foundations",
        title: "Module 1 Readiness Check",
        description:
          "Timed multiple-choice check covering stateless services, health probes, and safe rollouts.",
        durationMinutes: 15,
        maxAttempts: 2,
        passingScorePercent: 70,
        questions: [
          {
            id: "q1",
            prompt:
              "Why should a web API keep session state outside individual application instances?",
            sectionRef: "Topic 1 · Stateless Services & Horizontal Scaling",
            options: [
              { id: "a", label: "To eliminate the need for authentication tokens" },
              {
                id: "b",
                label: "So any healthy replica can serve requests during horizontal scaling",
              },
              { id: "c", label: "To prevent database indexing from slowing down writes" },
              { id: "d", label: "To allow browsers to enforce business rules directly" },
            ],
          },
          {
            id: "q2",
            prompt:
              "Which probe verifies that dependencies like PostgreSQL and Redis are reachable before routing traffic?",
            sectionRef: "Topic 1 · Stateless Services & Horizontal Scaling",
            options: [
              { id: "a", label: "/ready readiness probe" },
              { id: "b", label: "/static asset route" },
              { id: "c", label: "/metrics export only" },
              { id: "d", label: "Client-side localStorage flag" },
            ],
          },
          {
            id: "q3",
            prompt:
              "What is the recommended pattern when adding a required column to a live database table?",
            sectionRef: "Topic 1 · Zero-Downtime Releases & Rollbacks",
            options: [
              { id: "a", label: "Drop and recreate the table during peak traffic" },
              {
                id: "b",
                label: "Expand-and-contract across backward-compatible deployments",
              },
              { id: "c", label: "Disable all automated tests during rollout" },
              { id: "d", label: "Store the column exclusively in browser cookies" },
            ],
          },
        ],
      },
    ],
    assignments: [
      {
        id: "cld-asg-1",
        courseId: "cloud-foundations",
        title: "Resilience Blueprint Memo",
        description:
          "Draft a concise architecture memo outlining timeout budgets, retry safety, and degraded-mode UX for an LMS.",
        dueDate: "2026-12-30",
        maxPoints: 100,
        allowedFileTypes: [".pdf", ".docx", ".md"],
        maxFileSizeMb: 25,
        rubric: [
          {
            id: "rub-1",
            criterion: "Failure Mode Analysis",
            description: "Identifies key downstream failure points and blast radius.",
            maxPoints: 30,
          },
          {
            id: "rub-2",
            criterion: "Timeout & Retry Strategy",
            description: "Specifies bounded timeouts, backoff, and idempotency.",
            maxPoints: 35,
          },
          {
            id: "rub-3",
            criterion: "Graceful Degradation UX",
            description: "Explains how learners complete core workflows during outages.",
            maxPoints: 20,
          },
          {
            id: "rub-4",
            criterion: "Clarity & Structure",
            description: "Clear diagrams, concise trade-offs, and readable prose.",
            maxPoints: 15,
          },
        ],
      },
    ],
  },
  {
    id: "appsec-essentials",
    code: "SEC-204",
    title: "Application Security & RBAC",
    category: "Security",
    difficulty: "Intermediate",
    instructorName: "Prof. Daniel Okafor (Demo)",
    status: "published",
    durationHours: 18,
    enrolledCount: 142,
    summary:
      "Server-side authorization, attempt-limit integrity, audit logging, and safe CSV/RAG data boundaries.",
    prerequisiteCourseIds: ["cloud-foundations"],
    topics: [
      {
        id: "sec-topic-1",
        courseId: "appsec-essentials",
        title: "Topic 1: Trust Boundaries & Authorization",
        order: 1,
        description:
          "Why client-side UI hiding is never a security boundary.",
        lessons: [
          {
            id: "sec-l1",
            topicId: "sec-topic-1",
            title: "Server-Side Policy Enforcement",
            type: "reading",
            durationMinutes: 25,
            summary:
              "Enforce RBAC, prerequisite gating, and attempt limits inside authoritative API transactions.",
            content: [
              "Frontend route guards and locked lesson badges improve usability, but attackers can bypass the browser entirely using curl or scripted requests.",
              "Every mutation and protected read in EduSphere must check role, enrollment ownership, prerequisite completion, and attempt count inside apps/api.",
            ],
            keyTakeaways: [
              "Treat the browser as an untrusted client.",
              "Return 403/409 from the API when prerequisites or attempt limits are violated.",
            ],
            prerequisiteLessonIds: [],
          },
          {
            id: "sec-l2",
            topicId: "sec-topic-1",
            title: "Tamper-Resistant Grading & Certificates",
            type: "reading",
            durationMinutes: 30,
            summary:
              "Prevent mass-assignment grade spoofing, strip answer keys, and sign issued certificates.",
            content: [
              "DTO schemas must strictly allowlist learner-writable fields so request bodies cannot inject score, passed, or role attributes.",
              "Certificate issuance queries finalized DB records server-side and stores verifiable, revocable tokens.",
            ],
            keyTakeaways: [
              "Never serialize answer keys in learner assessment payloads.",
              "Maintain append-only audit logs for grade adjustments and revocations.",
            ],
            prerequisiteLessonIds: ["sec-l1"],
          },
        ],
      },
    ],
    assessments: [
      {
        id: "sec-quiz-1",
        courseId: "appsec-essentials",
        title: "Security Invariants Checkpoint",
        description:
          "Evaluate your understanding of RBAC, mass assignment, and atomic attempt checks.",
        durationMinutes: 20,
        maxAttempts: 2,
        passingScorePercent: 75,
        questions: [
          {
            id: "sq1",
            prompt: "Where must lesson prerequisite unlock rules be authoritatively enforced?",
            sectionRef: "Topic 1 · Server-Side Policy Enforcement",
            options: [
              { id: "a", label: "Inside CSS disabled button styles" },
              { id: "b", label: "In authoritative server-side API transactions" },
              { id: "c", label: "In React component state only" },
              { id: "d", label: "In URL query parameters" },
            ],
          },
          {
            id: "sq2",
            prompt: "Which practice prevents learners from spoofing grades via API payloads?",
            sectionRef: "Topic 1 · Tamper-Resistant Grading & Certificates",
            options: [
              { id: "a", label: "Allowlisting writable DTO fields and ignoring score inputs" },
              { id: "b", label: "Hiding the grade field in the HTML form" },
              { id: "c", label: "Sending the answer key encrypted in localStorage" },
              { id: "d", label: "Trusting the frontend's calculated percentage" },
            ],
          },
        ],
      },
    ],
    assignments: [
      {
        id: "sec-asg-1",
        courseId: "appsec-essentials",
        title: "Threat Model: Assessment Engine",
        description:
          "Submit a threat model covering attempt-limit race conditions, grade tampering, and certificate forgery.",
        dueDate: "2027-01-05",
        maxPoints: 100,
        allowedFileTypes: [".pdf", ".md", ".zip"],
        maxFileSizeMb: 25,
        rubric: [
          {
            id: "srub-1",
            criterion: "Invariant Coverage",
            description: "Covers lesson unlock, attempt limits, grades, and certificates.",
            maxPoints: 40,
          },
          {
            id: "srub-2",
            criterion: "Mitigation Depth",
            description: "Proposes transactional locks, DTO allowlists, and audit trails.",
            maxPoints: 40,
          },
          {
            id: "srub-3",
            criterion: "Verification Tests",
            description: "Defines negative security tests for each invariant.",
            maxPoints: 20,
          },
        ],
      },
    ],
  },
  {
    id: "data-analytics-lms",
    code: "DAT-301",
    title: "Learning Analytics & Retrieval Systems",
    category: "Data & AI",
    difficulty: "Advanced",
    instructorName: "Dr. Elena Nowak (Demo)",
    status: "published",
    durationHours: 20,
    enrolledCount: 96,
    summary:
      "Cohort funnel metrics, item difficulty analysis, CSV safety, and ACL-scoped pgvector retrieval.",
    prerequisiteCourseIds: ["cloud-foundations", "appsec-essentials"],
    topics: [
      {
        id: "dat-topic-1",
        courseId: "data-analytics-lms",
        title: "Topic 1: Grounded RAG Pipelines",
        order: 1,
        description:
          "Designing retrieval pipelines that respect course ACLs and degrade gracefully.",
        lessons: [
          {
            id: "dat-l1",
            topicId: "dat-topic-1",
            title: "ACL-Scoped Vector Search & Citations",
            type: "reading",
            durationMinutes: 25,
            summary:
              "Filter vector similarity queries by enrolled course IDs and cite source sections.",
            content: [
              "Embeddings must store metadata such as course_id and version_id so learners never retrieve draft or unauthorized course content.",
              "Returning explicit citations lets learners verify AI answers against authoritative lesson text.",
            ],
            keyTakeaways: [
              "Apply tenant/course ACL filters before ranking vector matches.",
              "Provide deterministic mock mode (AI_PROVIDER=mock) for CI and local demos.",
            ],
            prerequisiteLessonIds: [],
          },
        ],
      },
    ],
    assessments: [],
    assignments: [],
  },
  {
    id: "authoring-studio-draft",
    code: "AUT-110",
    title: "Accessible Course Authoring Workshop",
    category: "Instructional Design",
    difficulty: "Beginner",
    instructorName: "Jordan Lee (Demo)",
    status: "draft",
    durationHours: 8,
    enrolledCount: 0,
    summary:
      "Draft curriculum covering semantic structure, rubric calibration, and WCAG AA contrast guidelines.",
    prerequisiteCourseIds: [],
    topics: [
      {
        id: "aut-topic-1",
        courseId: "authoring-studio-draft",
        title: "Topic 1: Inclusive Content Design",
        order: 1,
        description: "Structuring lessons for keyboard and screen-reader accessibility.",
        lessons: [
          {
            id: "aut-l1",
            topicId: "aut-topic-1",
            title: "Drafting Clear Rubrics",
            type: "reading",
            durationMinutes: 15,
            summary: "Align rubric criteria directly to measurable learning outcomes.",
            content: [
              "Well-calibrated rubrics make manual grading faster, fairer, and easier to moderate across multiple assessors.",
            ],
            keyTakeaways: [
              "Link each rubric row to an observable criterion and point weight.",
            ],
            prerequisiteLessonIds: [],
          },
        ],
      },
    ],
    assessments: [],
    assignments: [],
  },
];

export const INITIAL_ENROLLED_COURSE_IDS = [
  "cloud-foundations",
  "appsec-essentials",
];

export const INITIAL_COMPLETED_LESSON_IDS = ["cld-l1", "sec-l1"];

export const INITIAL_RECENT_GRADES: RecentGrade[] = [
  {
    id: "gr-1",
    courseId: "cloud-foundations",
    courseTitle: "Cloud Architecture Foundations",
    itemTitle: "Architecture Principles Warmup",
    itemType: "Assessment",
    scoreLabel: "88 / 100",
    percent: 88,
    status: "Passed",
    gradedAt: "2026-12-18",
  },
  {
    id: "gr-2",
    courseId: "appsec-essentials",
    courseTitle: "Application Security & RBAC",
    itemTitle: "Trust Boundary Diagram",
    itemType: "Assignment",
    scoreLabel: "92 / 100",
    percent: 92,
    status: "Graded",
    gradedAt: "2026-12-20",
  },
];

export const INITIAL_CERTIFICATES: EarnedCertificate[] = [
  {
    id: "cert-1",
    courseId: "cloud-foundations",
    courseTitle: "Orientation: Orion LMS Foundations",
    issuedAt: "2026-12-10",
    verificationCode: "EDU-DEMO-9042-K7",
    status: "Issued",
  },
];

export const INITIAL_SUBMISSIONS: AssignmentSubmission[] = [
  {
    id: "sub-demo-1",
    assignmentId: "sec-asg-1",
    courseId: "appsec-essentials",
    learnerName: "Alex Rivera (Demo Learner)",
    submissionText:
      "Initial threat model draft covering role checks and atomic attempt counters across API routes.",
    fileName: "threat-model-draft.md",
    fileType: "text/markdown",
    fileSizeMb: 0.4,
    status: "draft",
    submittedAt: "2026-12-21T14:20:00Z",
  },
];

export const COHORT_REPORTS: CohortReport[] = [
  {
    id: "coh-1",
    cohortName: "Winter 2026 — Cohort A",
    courseTitle: "Cloud Architecture Foundations",
    enrolledLearners: 92,
    completionRatePercent: 78,
    averageScorePercent: 84,
    atRiskCount: 6,
  },
  {
    id: "coh-2",
    cohortName: "Winter 2026 — Cohort B",
    courseTitle: "Application Security & RBAC",
    enrolledLearners: 74,
    completionRatePercent: 64,
    averageScorePercent: 79,
    atRiskCount: 11,
  },
  {
    id: "coh-3",
    cohortName: "Winter 2026 — Cohort C",
    courseTitle: "Learning Analytics & Retrieval Systems",
    enrolledLearners: 48,
    completionRatePercent: 52,
    averageScorePercent: 81,
    atRiskCount: 8,
  },
];

export const PENDING_SUBMISSIONS_QUEUE: PendingSubmissionRow[] = [
  {
    id: "ps-1",
    learnerLabel: "Learner #1042 (Demo)",
    courseTitle: "Cloud Architecture Foundations",
    itemTitle: "Resilience Blueprint Memo",
    submittedAt: "2026-12-22 09:15 UTC",
    waitingHours: 14,
    priority: "Standard",
  },
  {
    id: "ps-2",
    learnerLabel: "Learner #1088 (Demo)",
    courseTitle: "Application Security & RBAC",
    itemTitle: "Threat Model: Assessment Engine",
    submittedAt: "2026-12-21 17:40 UTC",
    waitingHours: 30,
    priority: "High",
  },
  {
    id: "ps-3",
    learnerLabel: "Learner #1119 (Demo)",
    courseTitle: "Application Security & RBAC",
    itemTitle: "Threat Model: Assessment Engine",
    submittedAt: "2026-12-22 11:05 UTC",
    waitingHours: 12,
    priority: "Standard",
  },
];

export const AT_RISK_LEARNERS: AtRiskLearnerRow[] = [
  {
    id: "ar-1",
    learnerLabel: "Learner #1027 (Demo)",
    courseTitle: "Application Security & RBAC",
    progressPercent: 22,
    missedDeadlines: 2,
    lastActiveDaysAgo: 9,
    riskLevel: "High",
    signal: "Missed 2 deadlines · no login in 9 days",
  },
  {
    id: "ar-2",
    learnerLabel: "Learner #1063 (Demo)",
    courseTitle: "Cloud Architecture Foundations",
    progressPercent: 35,
    missedDeadlines: 1,
    lastActiveDaysAgo: 6,
    riskLevel: "Medium",
    signal: "Quiz retry limit near · slowed lesson pace",
  },
  {
    id: "ar-3",
    learnerLabel: "Learner #1104 (Demo)",
    courseTitle: "Learning Analytics & Retrieval Systems",
    progressPercent: 18,
    missedDeadlines: 2,
    lastActiveDaysAgo: 12,
    riskLevel: "High",
    signal: "Prerequisite bottleneck · inactive 12 days",
  },
];

export const CERTIFICATE_ELIGIBILITY_ROWS: CertificateEligibilityRow[] = [
  {
    id: "ce-1",
    learnerLabel: "Learner #1008 (Demo)",
    courseTitle: "Cloud Architecture Foundations",
    lessonsCompleted: "3 / 3",
    assessmentPassed: true,
    assignmentsGraded: true,
    eligibility: "Eligible",
    reason: "All server-verified requirements met (awaiting issuance job).",
  },
  {
    id: "ce-2",
    learnerLabel: "Learner #1042 (Demo)",
    courseTitle: "Cloud Architecture Foundations",
    lessonsCompleted: "3 / 3",
    assessmentPassed: true,
    assignmentsGraded: false,
    eligibility: "Pending",
    reason: "Assignment pending assessor finalization.",
  },
  {
    id: "ce-3",
    learnerLabel: "Learner #1027 (Demo)",
    courseTitle: "Application Security & RBAC",
    lessonsCompleted: "0 / 2",
    assessmentPassed: false,
    assignmentsGraded: false,
    eligibility: "Blocked",
    reason: "Required lessons and passing assessment incomplete.",
  },
];

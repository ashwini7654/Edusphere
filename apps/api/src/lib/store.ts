import { hashPassword } from "./password";
import type {
  AssessmentRecord,
  AssignmentRecord,
  AssignmentSubmissionRecord,
  CertificateRecord,
  CourseRecord,
  EnrollmentRecord,
  LessonProgressRecord,
  NotificationRecord,
  PublicUser,
  RefreshTokenRecord,
  Role,
  UserRecord,
} from "../types/domain";

export interface DemoAccountSeed {
  id: string;
  email: string;
  password: string;
  displayName: string;
  role: Role;
  bio: string;
  timezone: string;
}

/** Synthetic local-only demo accounts for all 5 roles. */
export const DEMO_ACCOUNT_SEEDS: DemoAccountSeed[] = [
  {
    id: "usr-learner-1",
    email: "learner@edusphere.local",
    password: "EduLearner!2026",
    displayName: "Maya Lin",
    role: "learner",
    bio: "Software engineer studying distributed systems and application security.",
    timezone: "UTC",
  },
  {
    id: "usr-instructor-1",
    email: "instructor@edusphere.local",
    password: "EduInstructor!2026",
    displayName: "Dr. Daniel Okafor",
    role: "instructor",
    bio: "Lead instructor for Cloud Architecture and Security cohorts.",
    timezone: "America/New_York",
  },
  {
    id: "usr-author-1",
    email: "author@edusphere.local",
    password: "EduAuthor!2026",
    displayName: "Priya Nair",
    role: "course_author",
    bio: "Curriculum architect designing hands-on assessment tracks.",
    timezone: "Asia/Kolkata",
  },
  {
    id: "usr-assessor-1",
    email: "assessor@edusphere.local",
    password: "EduAssessor!2026",
    displayName: "Tomasz Nowak",
    role: "assessor",
    bio: "Technical assessor specializing in rubric calibration and moderation.",
    timezone: "Europe/Warsaw",
  },
  {
    id: "usr-admin-1",
    email: "admin@edusphere.local",
    password: "EduAdmin!2026",
    displayName: "Claire Bennett",
    role: "admin",
    bio: "Platform administrator overseeing access policies and certificates.",
    timezone: "UTC",
  },
];

export function toPublicUser(user: UserRecord): PublicUser {
  const { passwordHash: _passwordHash, ...safe } = user;
  return safe;
}

export class InMemoryStore {
  public users: Map<string, UserRecord> = new Map();
  public usersByEmail: Map<string, string> = new Map();
  public refreshTokens: Map<string, RefreshTokenRecord> = new Map();
  public courses: Map<string, CourseRecord> = new Map();
  public enrollments: EnrollmentRecord[] = [];
  public lessonProgress: LessonProgressRecord[] = [];
  public assessments: Map<string, AssessmentRecord> = new Map();
  public attempts: Map<string, import("../types/domain").AssessmentAttemptRecord[]> = new Map();
  public assignments: Map<string, AssignmentRecord> = new Map();
  public submissions: Map<string, AssignmentSubmissionRecord> = new Map();
  public certificates: CertificateRecord[] = [];
  public notifications: NotificationRecord[] = [];
  public aiApprovals: import("../modules/ai/approvals").AiApprovalRecord[] = [];
  public auditEvents: Array<{
    id: string;
    actorId: string;
    actorRole: string;
    action: string;
    entityType: string;
    entityId: string;
    metadata: Record<string, unknown>;
    createdAt: string;
  }> = [];

  constructor() {
    this.seed();
  }

  private seed(): void {
    const now = "2026-12-20T10:00:00.000Z";

    for (const acc of DEMO_ACCOUNT_SEEDS) {
      const user: UserRecord = {
        id: acc.id,
        email: acc.email.toLowerCase(),
        passwordHash: hashPassword(acc.password),
        displayName: acc.displayName,
        role: acc.role,
        bio: acc.bio,
        timezone: acc.timezone,
        notificationPrefs: {
          deadlines: true,
          grades: true,
          certificates: true,
          announcements: false,
        },
        createdAt: now,
        updatedAt: now,
      };
      this.users.set(user.id, user);
      this.usersByEmail.set(user.email, user.id);
    }

    const courses: CourseRecord[] = [
      {
        id: "cloud-foundations",
        code: "CLD-101",
        title: "Cloud Architecture Foundations",
        category: "Cloud & Infrastructure",
        difficulty: "Beginner",
        instructorId: "usr-instructor-1",
        instructorName: "Dr. Daniel Okafor",
        status: "published",
        durationHours: 14,
        summary:
          "Core principles of stateless services, safe schema evolution, health probes, and graceful degradation.",
        prerequisiteCourseIds: [],
        createdAt: now,
        updatedAt: now,
        topics: [
          {
            id: "cld-topic-1",
            courseId: "cloud-foundations",
            title: "Core Architecture Principles",
            description: "Design goals for reliability, horizontal scaling, and failure isolation.",
            order: 1,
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
                ],
                keyTakeaways: [
                  "Keep request handlers stateless and store durable state in PostgreSQL or Redis.",
                  "Differentiate liveness (/health) from dependency readiness (/ready).",
                ],
                prerequisiteLessonIds: [],
                order: 1,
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
                  "Safe schema evolution uses expand-and-contract migrations: add nullable columns first, deploy dual-read code, backfill records, then enforce constraints.",
                ],
                keyTakeaways: [
                  "Use expand-and-contract migrations for zero-downtime releases.",
                  "Keep rollback steps rehearsed and observable.",
                ],
                prerequisiteLessonIds: ["cld-l1"],
                order: 2,
              },
            ],
          },
          {
            id: "cld-topic-2",
            courseId: "cloud-foundations",
            title: "Observability & Resilience",
            description: "Structured logging, timeouts, circuit breakers, and graceful degradation.",
            order: 2,
            lessons: [
              {
                id: "cld-l3",
                topicId: "cld-topic-2",
                title: "Graceful Degradation & Timeouts",
                type: "lab",
                durationMinutes: 35,
                summary:
                  "Applying request deadlines and fallbacks when downstream AI or analytics services fail.",
                content: [
                  "Optional capabilities such as study assistants should never block core learning or grading workflows.",
                  "Wrap optional calls with bounded timeouts, retry policies, and explicit fallback responses.",
                ],
                keyTakeaways: [
                  "Set bounded timeouts on every upstream call.",
                  "Isolate optional AI features so outages leave core LMS workflows intact.",
                ],
                prerequisiteLessonIds: ["cld-l2"],
                order: 1,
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
        instructorId: "usr-instructor-1",
        instructorName: "Dr. Daniel Okafor",
        status: "published",
        durationHours: 18,
        summary:
          "Server-side authorization, attempt-limit integrity, audit logging, and safe CSV/RAG boundaries.",
        prerequisiteCourseIds: ["cloud-foundations"],
        createdAt: now,
        updatedAt: now,
        topics: [
          {
            id: "sec-topic-1",
            courseId: "appsec-essentials",
            title: "Trust Boundaries & Authorization",
            description: "Why client-side UI hiding is never a security boundary.",
            order: 1,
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
                  "Frontend route guards improve usability, but callers can bypass browsers directly.",
                  "Every mutation and protected read checks role, ownership, prerequisite completion, and attempt caps in apps/api.",
                ],
                keyTakeaways: [
                  "Treat the browser as an untrusted client.",
                  "Return 403/409 from the API when policies are violated.",
                ],
                prerequisiteLessonIds: [],
                order: 1,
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
                  "DTO schemas strictly allowlist writable fields so requests cannot inject score or role attributes.",
                ],
                keyTakeaways: [
                  "Never serialize answer keys in learner payloads.",
                  "Keep append-only audit logs for grade adjustments.",
                ],
                prerequisiteLessonIds: ["sec-l1"],
                order: 2,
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
        instructorId: "usr-author-1",
        instructorName: "Priya Nair",
        status: "published",
        durationHours: 20,
        summary:
          "Cohort funnel metrics, item difficulty analysis, CSV safety, and ACL-scoped pgvector retrieval.",
        prerequisiteCourseIds: ["cloud-foundations", "appsec-essentials"],
        createdAt: now,
        updatedAt: now,
        topics: [
          {
            id: "dat-topic-1",
            courseId: "data-analytics-lms",
            title: "Grounded RAG Pipelines",
            description: "Designing retrieval pipelines that respect course ACLs and degrade gracefully.",
            order: 1,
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
                  "Embeddings must carry course_id and version_id metadata so learners never retrieve draft or unauthorized material.",
                ],
                keyTakeaways: [
                  "Apply ACL filters before ranking vector matches.",
                ],
                prerequisiteLessonIds: [],
                order: 1,
              },
            ],
          },
        ],
      },
      {
        id: "authoring-studio-draft",
        code: "AUT-110",
        title: "Accessible Course Authoring Workshop",
        category: "Instructional Design",
        difficulty: "Beginner",
        instructorId: "usr-author-1",
        instructorName: "Priya Nair",
        status: "draft",
        durationHours: 8,
        summary:
          "Draft curriculum covering semantic structure, rubric calibration, and WCAG AA contrast guidelines.",
        prerequisiteCourseIds: [],
        createdAt: now,
        updatedAt: now,
        topics: [
          {
            id: "aut-topic-1",
            courseId: "authoring-studio-draft",
            title: "Inclusive Content Design",
            description: "Structuring lessons for keyboard and screen-reader accessibility.",
            order: 1,
            lessons: [
              {
                id: "aut-l1",
                topicId: "aut-topic-1",
                title: "Drafting Clear Rubrics",
                type: "reading",
                durationMinutes: 15,
                summary: "Align rubric criteria directly to measurable learning outcomes.",
                content: [
                  "Calibrated rubrics make manual grading faster, fairer, and easier to moderate.",
                ],
                keyTakeaways: [
                  "Link each rubric row to an observable criterion and point weight.",
                ],
                prerequisiteLessonIds: [],
                order: 1,
              },
            ],
          },
        ],
      },
    ];

    for (const c of courses) {
      this.courses.set(c.id, c);
    }

    // Seed enrollments for default learner
    this.enrollments.push(
      {
        id: "enr-1",
        userId: "usr-learner-1",
        courseId: "cloud-foundations",
        enrolledAt: "2026-12-10T09:00:00.000Z",
      },
      {
        id: "enr-2",
        userId: "usr-learner-1",
        courseId: "appsec-essentials",
        enrolledAt: "2026-12-12T09:00:00.000Z",
      },
    );

    // Seed initial lesson progress
    this.lessonProgress.push(
      {
        userId: "usr-learner-1",
        courseId: "cloud-foundations",
        lessonId: "cld-l1",
        completedAt: "2026-12-11T15:00:00.000Z",
      },
      {
        userId: "usr-learner-1",
        courseId: "appsec-essentials",
        lessonId: "sec-l1",
        completedAt: "2026-12-14T16:30:00.000Z",
      },
    );

    // Seed assessments with server-only correctOptionId
    const assessments: AssessmentRecord[] = [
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
            sectionRef: "Core Architecture Principles · Stateless Services",
            options: [
              { id: "a", label: "To eliminate the need for authentication tokens" },
              {
                id: "b",
                label: "So any healthy replica can serve requests during horizontal scaling",
              },
              { id: "c", label: "To prevent database indexing from slowing down writes" },
              { id: "d", label: "To allow browsers to enforce business rules directly" },
            ],
            correctOptionId: "b",
          },
          {
            id: "q2",
            prompt:
              "Which probe verifies that dependencies like PostgreSQL and Redis are reachable before routing traffic?",
            sectionRef: "Core Architecture Principles · Stateless Services",
            options: [
              { id: "a", label: "/ready readiness probe" },
              { id: "b", label: "/static asset route" },
              { id: "c", label: "/metrics export only" },
              { id: "d", label: "Client-side localStorage flag" },
            ],
            correctOptionId: "a",
          },
          {
            id: "q3",
            prompt:
              "What is the recommended pattern when adding a required column to a live database table?",
            sectionRef: "Core Architecture Principles · Zero-Downtime Releases",
            options: [
              { id: "a", label: "Drop and recreate the table during peak traffic" },
              {
                id: "b",
                label: "Expand-and-contract across backward-compatible deployments",
              },
              { id: "c", label: "Disable all automated tests during rollout" },
              { id: "d", label: "Store the column exclusively in browser cookies" },
            ],
            correctOptionId: "b",
          },
        ],
      },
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
            sectionRef: "Trust Boundaries · Server-Side Policy Enforcement",
            options: [
              { id: "a", label: "Inside CSS disabled button styles" },
              { id: "b", label: "In authoritative server-side API transactions" },
              { id: "c", label: "In React component state only" },
              { id: "d", label: "In URL query parameters" },
            ],
            correctOptionId: "b",
          },
          {
            id: "sq2",
            prompt: "Which practice prevents learners from spoofing grades via API payloads?",
            sectionRef: "Trust Boundaries · Tamper-Resistant Grading",
            options: [
              { id: "a", label: "Allowlisting writable DTO fields and ignoring score inputs" },
              { id: "b", label: "Hiding the grade field in the HTML form" },
              { id: "c", label: "Sending the answer key encrypted in localStorage" },
              { id: "d", label: "Trusting the frontend's calculated percentage" },
            ],
            correctOptionId: "a",
          },
        ],
      },
    ];

    for (const a of assessments) {
      this.assessments.set(a.id, a);
    }

    // Seed assignments with rubrics
    const assignments: AssignmentRecord[] = [
      {
        id: "cld-asg-1",
        courseId: "cloud-foundations",
        title: "Resilience Blueprint Memo",
        description:
          "Draft an architecture memo outlining timeout budgets, retry safety, and degraded-mode UX.",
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
    ];

    for (const asg of assignments) {
      this.assignments.set(asg.id, asg);
    }

    // Seed one pending submission for the assessor queue
    this.submissions.set("sub-seed-1", {
      id: "sub-seed-1",
      assignmentId: "sec-asg-1",
      courseId: "appsec-essentials",
      userId: "usr-learner-1",
      learnerName: "Maya Lin",
      submissionText:
        "Threat model covering atomic attempt reservation, DTO field allowlists, and revocable certificate tokens.",
      fileName: "assessment-threat-model.pdf",
      fileType: "application/pdf",
      fileSizeMb: 1.8,
      status: "submitted",
      submittedAt: "2026-12-22T09:15:00.000Z",
    });

    // Seed one issued orientation certificate
    this.certificates.push({
      id: "cert-seed-1",
      userId: "usr-learner-1",
      learnerName: "Maya Lin",
      courseId: "orientation-101",
      courseCode: "ORI-100",
      courseTitle: "Orion LMS Security & Workflow Orientation",
      issuedAt: "2026-12-10T12:00:00.000Z",
      verificationCode: "EDU-ORI-9042-K7",
      scorePercent: 95,
      status: "issued",
    });

    // Seed notifications for learner & assessor
    this.notifications.push(
      {
        id: "ntf-1",
        userId: "usr-learner-1",
        type: "deadline",
        title: "Upcoming deadline: Resilience Blueprint Memo",
        message: "Due Dec 30, 2026 for Cloud Architecture Foundations.",
        link: "/courses/cloud-foundations/assignments/cld-asg-1",
        read: false,
        createdAt: "2026-12-22T08:00:00.000Z",
      },
      {
        id: "ntf-2",
        userId: "usr-learner-1",
        type: "certificate_issued",
        title: "Certificate issued",
        message: "Your certificate for Orion LMS Security & Workflow Orientation is ready.",
        link: "/certificates",
        read: false,
        createdAt: "2026-12-10T12:05:00.000Z",
      },
      {
        id: "ntf-3",
        userId: "usr-learner-1",
        type: "grade_posted",
        title: "New feedback available",
        message: "Your orientation check passed with 95%.",
        link: "/dashboard",
        read: true,
        createdAt: "2026-12-10T11:55:00.000Z",
      },
      {
        id: "ntf-4",
        userId: "usr-assessor-1",
        type: "system",
        title: "Pending submission in queue",
        message: "Maya Lin submitted Threat Model: Assessment Engine.",
        link: "/admin/reports",
        read: false,
        createdAt: "2026-12-22T09:16:00.000Z",
      },
    );
  }
}

export function createStore(): InMemoryStore {
  return new InMemoryStore();
}

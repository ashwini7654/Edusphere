export type UserRole =
  | "Learner"
  | "Instructor"
  | "Course Author"
  | "Assessor"
  | "Administrator";

export type ApiRole =
  | "learner"
  | "instructor"
  | "course_author"
  | "assessor"
  | "admin";

export const ALL_ROLES: UserRole[] = [
  "Learner",
  "Instructor",
  "Course Author",
  "Assessor",
  "Administrator",
];

export const API_ROLE_TO_LABEL: Record<ApiRole, UserRole> = {
  learner: "Learner",
  instructor: "Instructor",
  course_author: "Course Author",
  assessor: "Assessor",
  admin: "Administrator",
};

export interface NotificationPrefs {
  deadlines: boolean;
  grades: boolean;
  certificates: boolean;
  announcements: boolean;
}

export interface UserProfile {
  id: string;
  email: string;
  displayName: string;
  role: UserRole;
  bio: string;
  timezone: string;
  notificationPrefs: NotificationPrefs;
}

export interface NotificationItem {
  id: string;
  type: "deadline" | "grade_posted" | "certificate_issued" | "enrollment" | "system";
  title: string;
  message: string;
  link?: string;
  read: boolean;
  createdAt: string;
}

export type CourseStatus = "draft" | "published";
export type DifficultyLevel = "Beginner" | "Intermediate" | "Advanced";
export type LessonType = "reading" | "video" | "lab";
export type SubmissionStatus =
  | "not_started"
  | "draft"
  | "submitted"
  | "graded"
  | "needs_revision";

export interface Lesson {
  id: string;
  topicId: string;
  title: string;
  type: LessonType;
  durationMinutes: number;
  summary: string;
  content: string[];
  keyTakeaways: string[];
  /**
   * Visual-only prerequisite IDs in the frontend demo.
   * Authoritative enforcement MUST happen server-side in apps/api.
   */
  prerequisiteLessonIds: string[];
}

export interface Topic {
  id: string;
  courseId: string;
  title: string;
  order: number;
  description: string;
  lessons: Lesson[];
}

export interface AssessmentQuestion {
  id: string;
  prompt: string;
  options: { id: string; label: string }[];
  sectionRef: string;
}

export interface Assessment {
  id: string;
  courseId: string;
  title: string;
  description: string;
  durationMinutes: number;
  maxAttempts: number;
  passingScorePercent: number;
  questions: AssessmentQuestion[];
}

export interface RubricCriterion {
  id: string;
  criterion: string;
  description: string;
  maxPoints: number;
}

export interface Assignment {
  id: string;
  courseId: string;
  title: string;
  description: string;
  dueDate: string;
  maxPoints: number;
  allowedFileTypes: string[];
  maxFileSizeMb: number;
  rubric: RubricCriterion[];
}

export interface Course {
  id: string;
  code: string;
  title: string;
  category: string;
  difficulty: DifficultyLevel;
  instructorName: string;
  status: CourseStatus;
  durationHours: number;
  enrolledCount: number;
  summary: string;
  prerequisiteCourseIds: string[];
  topics: Topic[];
  assessments: Assessment[];
  assignments: Assignment[];
}

export interface AssessmentAttemptSummary {
  id: string;
  assessmentId: string;
  courseId: string;
  attemptNumber: number;
  submittedAt: string;
  answeredCount: number;
  totalQuestions: number;
  scorePercent: number;
  passed: boolean;
  receiptId: string;
}

export interface AssignmentSubmission {
  id: string;
  assignmentId: string;
  courseId: string;
  learnerName: string;
  submissionText: string;
  fileName: string;
  fileType: string;
  fileSizeMb: number;
  status: SubmissionStatus;
  submittedAt: string;
  score?: number;
  feedback?: string;
}

export interface RecentGrade {
  id: string;
  courseId: string;
  courseTitle: string;
  itemTitle: string;
  itemType: "Assessment" | "Assignment";
  scoreLabel: string;
  percent: number;
  status: "Passed" | "Graded" | "Pending Review";
  gradedAt: string;
}

export interface EarnedCertificate {
  id: string;
  courseId: string;
  courseCode?: string;
  courseTitle: string;
  learnerName?: string;
  issuedAt: string;
  verificationCode: string;
  scorePercent?: number;
  status: "Issued" | "Pending Eligibility" | "Revoked";
}

export interface CohortReport {
  id: string;
  cohortName: string;
  courseTitle: string;
  enrolledLearners: number;
  completionRatePercent: number;
  averageScorePercent: number;
  atRiskCount: number;
}

export interface PendingSubmissionRow {
  id: string;
  learnerLabel: string;
  courseTitle: string;
  itemTitle: string;
  submittedAt: string;
  waitingHours: number;
  priority: "Standard" | "High";
}

export interface AtRiskLearnerRow {
  id: string;
  learnerLabel: string;
  courseTitle: string;
  progressPercent: number;
  missedDeadlines: number;
  lastActiveDaysAgo: number;
  riskLevel: "Medium" | "High";
  signal: string;
}

export interface CertificateEligibilityRow {
  id: string;
  learnerLabel: string;
  courseTitle: string;
  lessonsCompleted: string;
  assessmentPassed: boolean;
  assignmentsGraded: boolean;
  eligibility: "Eligible" | "Pending" | "Blocked";
  reason: string;
}

export interface AiCitation {
  id: string;
  lessonTitle: string;
  section: string;
  courseTitle?: string;
}

export type AiFeedbackRating = "up" | "down" | null;

export interface AiMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  createdAt: string;
  citations?: AiCitation[];
  feedback?: AiFeedbackRating;
  correction?: string;
  streaming?: boolean;
  error?: string;
  cancelled?: boolean;
}

export interface AiContextInfo {
  surface: "dashboard" | "lesson" | "author" | "catalog" | "general";
  label: string;
  courseId?: string;
  courseTitle?: string;
  lessonId?: string;
  lessonTitle?: string;
}

export interface ApiMeta {
  dataSource: "demo-mock" | "api";
  timestamp: string;
}

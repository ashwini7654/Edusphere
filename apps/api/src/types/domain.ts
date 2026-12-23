export type Role =
  | "learner"
  | "instructor"
  | "course_author"
  | "assessor"
  | "admin";

export const ALL_ROLES: Role[] = [
  "learner",
  "instructor",
  "course_author",
  "assessor",
  "admin",
];

export interface NotificationPrefs {
  deadlines: boolean;
  grades: boolean;
  certificates: boolean;
  announcements: boolean;
}

export interface UserRecord {
  id: string;
  email: string;
  passwordHash: string;
  displayName: string;
  role: Role;
  bio: string;
  timezone: string;
  notificationPrefs: NotificationPrefs;
  createdAt: string;
  updatedAt: string;
}

export type PublicUser = Omit<UserRecord, "passwordHash">;

export type CourseStatus = "draft" | "published";
export type DifficultyLevel = "Beginner" | "Intermediate" | "Advanced";
export type LessonType = "reading" | "video" | "lab";

export interface LessonRecord {
  id: string;
  topicId: string;
  title: string;
  type: LessonType;
  durationMinutes: number;
  summary: string;
  content: string[];
  keyTakeaways: string[];
  prerequisiteLessonIds: string[];
  order: number;
}

export interface TopicRecord {
  id: string;
  courseId: string;
  title: string;
  description: string;
  order: number;
  lessons: LessonRecord[];
}

export interface CourseRecord {
  id: string;
  code: string;
  title: string;
  category: string;
  difficulty: DifficultyLevel;
  instructorId: string;
  instructorName: string;
  status: CourseStatus;
  durationHours: number;
  summary: string;
  prerequisiteCourseIds: string[];
  topics: TopicRecord[];
  createdAt: string;
  updatedAt: string;
}

export interface EnrollmentRecord {
  id: string;
  userId: string;
  courseId: string;
  enrolledAt: string;
}

export interface LessonProgressRecord {
  userId: string;
  courseId: string;
  lessonId: string;
  completedAt: string;
}

export interface AssessmentOption {
  id: string;
  label: string;
}

export interface AssessmentQuestionRecord {
  id: string;
  prompt: string;
  sectionRef: string;
  options: AssessmentOption[];
  /** Server-only field. MUST NEVER be returned to learners. */
  correctOptionId: string;
}

export interface AssessmentRecord {
  id: string;
  courseId: string;
  title: string;
  description: string;
  durationMinutes: number;
  maxAttempts: number;
  passingScorePercent: number;
  questions: AssessmentQuestionRecord[];
}

export interface AssessmentAttemptRecord {
  id: string;
  assessmentId: string;
  courseId: string;
  userId: string;
  attemptNumber: number;
  status: "in_progress" | "submitted";
  startedAt: string;
  submittedAt?: string;
  expiresAt: string;
  answers?: Record<string, string>;
  answeredCount?: number;
  totalQuestions: number;
  scorePercent?: number;
  passed?: boolean;
  receiptId?: string;
}

export interface RubricCriterion {
  id: string;
  criterion: string;
  description: string;
  maxPoints: number;
}

export interface AssignmentRecord {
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

export type SubmissionStatus = "submitted" | "graded" | "needs_revision";

export interface RubricScoreEntry {
  criterionId: string;
  pointsAwarded: number;
  comment?: string;
}

export interface AssignmentSubmissionRecord {
  id: string;
  assignmentId: string;
  courseId: string;
  userId: string;
  learnerName: string;
  submissionText: string;
  fileName: string;
  fileType: string;
  fileSizeMb: number;
  status: SubmissionStatus;
  submittedAt: string;
  gradedAt?: string;
  gradedBy?: string;
  totalScore?: number;
  rubricScores?: RubricScoreEntry[];
  feedback?: string;
}

export interface CertificateRecord {
  id: string;
  userId: string;
  learnerName: string;
  courseId: string;
  courseCode: string;
  courseTitle: string;
  issuedAt: string;
  verificationCode: string;
  scorePercent: number;
  status: "issued" | "revoked";
}

export type NotificationType =
  | "deadline"
  | "grade_posted"
  | "certificate_issued"
  | "enrollment"
  | "system";

export interface NotificationRecord {
  id: string;
  userId: string;
  type: NotificationType;
  title: string;
  message: string;
  link?: string;
  read: boolean;
  createdAt: string;
}

export interface RefreshTokenRecord {
  jti: string;
  userId: string;
  expiresAt: number;
  revoked: boolean;
}

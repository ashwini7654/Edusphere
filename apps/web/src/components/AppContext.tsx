"use client";

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  INITIAL_CERTIFICATES,
  INITIAL_COMPLETED_LESSON_IDS,
  INITIAL_COURSES,
  INITIAL_ENROLLED_COURSE_IDS,
  INITIAL_RECENT_GRADES,
  INITIAL_SUBMISSIONS,
} from "@/lib/mockData";
import type {
  AiContextInfo,
  Assessment,
  AssessmentAttemptSummary,
  AssignmentSubmission,
  Course,
  CourseStatus,
  EarnedCertificate,
  Lesson,
  RecentGrade,
  UserRole,
} from "@/types/lms";

interface AppContextValue {
  activeRole: UserRole;
  setActiveRole: (role: UserRole) => void;
  courses: Course[];
  enrolledCourseIds: string[];
  enrollInCourse: (courseId: string) => void;
  completedLessonIds: string[];
  toggleLessonComplete: (lessonId: string) => void;
  isLessonUnlocked: (course: Course, lesson: Lesson) => boolean;
  attemptsByAssessment: Record<string, AssessmentAttemptSummary[]>;
  recordAssessmentAttempt: (attempt: AssessmentAttemptSummary, courseTitle: string, assessmentTitle: string) => void;
  submissionsByAssignment: Record<string, AssignmentSubmission>;
  saveAssignmentSubmission: (submission: AssignmentSubmission) => void;
  recentGrades: RecentGrade[];
  certificates: EarnedCertificate[];
  addLessonToCourse: (courseId: string, topicId: string, lesson: Lesson) => void;
  addAssessmentToCourse: (courseId: string, assessment: Assessment) => void;
  setCourseStatus: (courseId: string, status: CourseStatus) => void;
  aiEnabled: boolean;
  setAiEnabled: (enabled: boolean) => void;
  simulateAiOutage: boolean;
  setSimulateAiOutage: (outage: boolean) => void;
  aiOpen: boolean;
  setAiOpen: (open: boolean) => void;
  aiContext: AiContextInfo;
  setAiContext: (context: AiContextInfo) => void;
  openAiWithContext: (context: AiContextInfo) => void;
}

const DEFAULT_AI_CONTEXT: AiContextInfo = {
  surface: "general",
  label: "EduSphere General Context",
};

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({
  children,
  initialRole = "Learner",
}: {
  children: ReactNode;
  initialRole?: UserRole;
}) {
  const [activeRole, setActiveRole] = useState<UserRole>(initialRole);
  const [courses, setCourses] = useState<Course[]>(INITIAL_COURSES);
  const [enrolledCourseIds, setEnrolledCourseIds] = useState<string[]>(
    INITIAL_ENROLLED_COURSE_IDS,
  );
  const [completedLessonIds, setCompletedLessonIds] = useState<string[]>(
    INITIAL_COMPLETED_LESSON_IDS,
  );
  const [attemptsByAssessment, setAttemptsByAssessment] = useState<
    Record<string, AssessmentAttemptSummary[]>
  >({});
  const [submissionsByAssignment, setSubmissionsByAssignment] = useState<
    Record<string, AssignmentSubmission>
  >(() => {
    const map: Record<string, AssignmentSubmission> = {};
    for (const sub of INITIAL_SUBMISSIONS) {
      map[sub.assignmentId] = sub;
    }
    return map;
  });
  const [recentGrades, setRecentGrades] = useState<RecentGrade[]>(
    INITIAL_RECENT_GRADES,
  );
  const [certificates] = useState<EarnedCertificate[]>(INITIAL_CERTIFICATES);

  const [aiEnabled, setAiEnabled] = useState<boolean>(true);
  const [simulateAiOutage, setSimulateAiOutage] = useState<boolean>(false);
  const [aiOpen, setAiOpen] = useState<boolean>(false);
  const [aiContext, setAiContext] = useState<AiContextInfo>(DEFAULT_AI_CONTEXT);

  const enrollInCourse = useCallback((courseId: string) => {
    setEnrolledCourseIds((prev) =>
      prev.includes(courseId) ? prev : [...prev, courseId],
    );
  }, []);

  const toggleLessonComplete = useCallback((lessonId: string) => {
    setCompletedLessonIds((prev) =>
      prev.includes(lessonId)
        ? prev.filter((id) => id !== lessonId)
        : [...prev, lessonId],
    );
  }, []);

  const isLessonUnlocked = useCallback(
    (_course: Course, lesson: Lesson): boolean => {
      if (lesson.prerequisiteLessonIds.length === 0) return true;
      return lesson.prerequisiteLessonIds.every((prereqId) =>
        completedLessonIds.includes(prereqId),
      );
    },
    [completedLessonIds],
  );

  const recordAssessmentAttempt = useCallback(
    (
      attempt: AssessmentAttemptSummary,
      courseTitle: string,
      assessmentTitle: string,
    ) => {
      setAttemptsByAssessment((prev) => {
        const list = prev[attempt.assessmentId] ?? [];
        return { ...prev, [attempt.assessmentId]: [attempt, ...list] };
      });
      setRecentGrades((prev) => [
        {
          id: `gr-${attempt.id}`,
          courseId: attempt.courseId,
          courseTitle,
          itemTitle: assessmentTitle,
          itemType: "Assessment",
          scoreLabel: `${attempt.scorePercent}%`,
          percent: attempt.scorePercent,
          status: attempt.passed ? "Passed" : "Graded",
          gradedAt: new Date().toISOString().slice(0, 10),
        },
        ...prev,
      ]);
    },
    [],
  );

  const saveAssignmentSubmission = useCallback(
    (submission: AssignmentSubmission) => {
      setSubmissionsByAssignment((prev) => ({
        ...prev,
        [submission.assignmentId]: submission,
      }));
    },
    [],
  );

  const addLessonToCourse = useCallback(
    (courseId: string, topicId: string, lesson: Lesson) => {
      setCourses((prev) =>
        prev.map((course) => {
          if (course.id !== courseId) return course;
          return {
            ...course,
            topics: course.topics.map((topic) =>
              topic.id === topicId
                ? { ...topic, lessons: [...topic.lessons, lesson] }
                : topic,
            ),
          };
        }),
      );
    },
    [],
  );

  const addAssessmentToCourse = useCallback(
    (courseId: string, assessment: Assessment) => {
      setCourses((prev) =>
        prev.map((course) =>
          course.id === courseId
            ? { ...course, assessments: [...course.assessments, assessment] }
            : course,
        ),
      );
    },
    [],
  );

  const setCourseStatus = useCallback(
    (courseId: string, status: CourseStatus) => {
      setCourses((prev) =>
        prev.map((course) =>
          course.id === courseId ? { ...course, status } : course,
        ),
      );
    },
    [],
  );

  const openAiWithContext = useCallback((context: AiContextInfo) => {
    setAiContext(context);
    setAiOpen(true);
  }, []);

  const value = useMemo<AppContextValue>(
    () => ({
      activeRole,
      setActiveRole,
      courses,
      enrolledCourseIds,
      enrollInCourse,
      completedLessonIds,
      toggleLessonComplete,
      isLessonUnlocked,
      attemptsByAssessment,
      recordAssessmentAttempt,
      submissionsByAssignment,
      saveAssignmentSubmission,
      recentGrades,
      certificates,
      addLessonToCourse,
      addAssessmentToCourse,
      setCourseStatus,
      aiEnabled,
      setAiEnabled,
      simulateAiOutage,
      setSimulateAiOutage,
      aiOpen,
      setAiOpen,
      aiContext,
      setAiContext,
      openAiWithContext,
    }),
    [
      activeRole,
      courses,
      enrolledCourseIds,
      enrollInCourse,
      completedLessonIds,
      toggleLessonComplete,
      isLessonUnlocked,
      attemptsByAssessment,
      recordAssessmentAttempt,
      submissionsByAssignment,
      saveAssignmentSubmission,
      recentGrades,
      certificates,
      addLessonToCourse,
      addAssessmentToCourse,
      setCourseStatus,
      aiEnabled,
      simulateAiOutage,
      aiOpen,
      aiContext,
      openAiWithContext,
    ],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useAppContext(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) {
    throw new Error("useAppContext must be used inside <AppProvider>.");
  }
  return ctx;
}

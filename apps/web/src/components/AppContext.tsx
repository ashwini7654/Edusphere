"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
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
  NotificationItem,
  RecentGrade,
  UserProfile,
  UserRole,
} from "@/types/lms";

const DEFAULT_NOTIFICATIONS: NotificationItem[] = [
  {
    id: "ntf-1",
    type: "deadline",
    title: "Upcoming deadline: Resilience Blueprint Memo",
    message: "Due Dec 30, 2026 in Cloud Architecture Foundations.",
    link: "/courses/cloud-foundations/assignments/cld-asg-1",
    read: false,
    createdAt: "2026-12-22T08:00:00.000Z",
  },
  {
    id: "ntf-2",
    type: "certificate_issued",
    title: "Certificate ready to share",
    message: "Orientation: EduSphere Foundations certificate issued.",
    link: "/certificates",
    read: false,
    createdAt: "2026-12-10T12:05:00.000Z",
  },
  {
    id: "ntf-3",
    type: "grade_posted",
    title: "Assessment graded",
    message: "Architecture Principles Warmup scored 88 / 100.",
    link: "/dashboard",
    read: true,
    createdAt: "2026-12-18T15:30:00.000Z",
  },
];

function defaultProfile(role: UserRole): UserProfile {
  return {
    id: "usr-learner-1",
    email: "learner@edusphere.local",
    displayName: "Maya Lin",
    role,
    bio: "Software engineer studying distributed systems and application security.",
    timezone: "UTC",
    notificationPrefs: {
      deadlines: true,
      grades: true,
      certificates: true,
      announcements: false,
    },
  };
}

interface AppContextValue {
  isAuthenticated: boolean;
  authReady: boolean;
  activeRole: UserRole;
  setActiveRole: (role: UserRole) => void;
  user: UserProfile;
  accessToken: string | null;
  setAuthSession: (user: UserProfile, token: string | null) => void;
  signOut: () => void;
  updateProfile: (patch: Partial<UserProfile>) => void;
  notifications: NotificationItem[];
  unreadNotificationCount: number;
  markNotificationRead: (id: string) => void;
  markAllNotificationsRead: () => void;
  courses: Course[];
  enrolledCourseIds: string[];
  enrollInCourse: (courseId: string) => void;
  completedLessonIds: string[];
  toggleLessonComplete: (lessonId: string) => void;
  isLessonUnlocked: (course: Course, lesson: Lesson) => boolean;
  attemptsByAssessment: Record<string, AssessmentAttemptSummary[]>;
  recordAssessmentAttempt: (
    attempt: AssessmentAttemptSummary,
    courseTitle: string,
    assessmentTitle: string,
  ) => void;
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
  initialRole,
  initialAuthenticated,
}: {
  children: ReactNode;
  initialRole?: UserRole;
  initialAuthenticated?: boolean;
}) {
  const resolvedInitialAuth = initialAuthenticated ?? Boolean(initialRole);
  const resolvedRole = initialRole ?? "Learner";
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(resolvedInitialAuth);
  const [authReady, setAuthReady] = useState<boolean>(resolvedInitialAuth);
  const [activeRole, setActiveRoleState] = useState<UserRole>(resolvedRole);
  const [user, setUser] = useState<UserProfile>(() => defaultProfile(resolvedRole));
  const [accessToken, setAccessToken] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window === "undefined") {
      setAuthReady(true);
      return;
    }
    try {
      const savedUser = window.sessionStorage.getItem("edusphere_user");
      if (savedUser) {
        const parsed = JSON.parse(savedUser) as UserProfile;
        if (parsed && parsed.email && parsed.role) {
          setUser(parsed);
          setActiveRoleState(parsed.role);
          setIsAuthenticated(true);
        }
      }
    } catch {
      // Ignore storage read errors.
    } finally {
      setAuthReady(true);
    }
  }, []);
  const [notifications, setNotifications] = useState<NotificationItem[]>(
    DEFAULT_NOTIFICATIONS,
  );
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
  const [certificates] = useState<EarnedCertificate[]>(
    INITIAL_CERTIFICATES.map((c) => ({
      ...c,
      courseCode: c.courseCode ?? "ORI-100",
      learnerName: c.learnerName ?? "Maya Lin",
      scorePercent: c.scorePercent ?? 95,
    })),
  );

  const [aiEnabled, setAiEnabled] = useState<boolean>(true);
  const [simulateAiOutage, setSimulateAiOutage] = useState<boolean>(false);
  const [aiOpen, setAiOpen] = useState<boolean>(false);
  const [aiContext, setAiContext] = useState<AiContextInfo>(DEFAULT_AI_CONTEXT);

  const setActiveRole = useCallback((role: UserRole) => {
    setActiveRoleState(role);
    setUser((prev) => {
      const updated = { ...prev, role };
      if (typeof window !== "undefined") {
        try {
          window.sessionStorage.setItem("edusphere_active_role", role);
          window.sessionStorage.setItem("edusphere_user", JSON.stringify(updated));
        } catch {
          // Ignore storage quota errors in restricted environments.
        }
      }
      return updated;
    });
  }, []);

  const setAuthSession = useCallback((nextUser: UserProfile, token: string | null) => {
    setUser(nextUser);
    setActiveRoleState(nextUser.role);
    setAccessToken(token);
    setIsAuthenticated(true);
    setAuthReady(true);
    if (typeof window !== "undefined") {
      try {
        window.sessionStorage.setItem("edusphere_active_role", nextUser.role);
        window.sessionStorage.setItem("edusphere_user", JSON.stringify(nextUser));
      } catch {
        // Ignore storage errors.
      }
    }
  }, []);

  const signOut = useCallback(() => {
    setAccessToken(null);
    setIsAuthenticated(false);
    const resetUser = defaultProfile("Learner");
    setUser(resetUser);
    setActiveRoleState("Learner");
    if (typeof window !== "undefined") {
      try {
        window.sessionStorage.removeItem("edusphere_active_role");
        window.sessionStorage.removeItem("edusphere_user");
      } catch {
        // Ignore storage errors.
      }
    }
  }, []);

  const updateProfile = useCallback((patch: Partial<UserProfile>) => {
    setUser((prev) => ({
      ...prev,
      ...patch,
      notificationPrefs: patch.notificationPrefs
        ? { ...prev.notificationPrefs, ...patch.notificationPrefs }
        : prev.notificationPrefs,
    }));
  }, []);

  const markNotificationRead = useCallback((id: string) => {
    setNotifications((prev) =>
      prev.map((n) => (n.id === id ? { ...n, read: true } : n)),
    );
  }, []);

  const markAllNotificationsRead = useCallback(() => {
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
  }, []);

  const unreadNotificationCount = useMemo(
    () => notifications.filter((n) => !n.read).length,
    [notifications],
  );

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
      setNotifications((prev) => [
        {
          id: `ntf-${Date.now()}`,
          type: "grade_posted",
          title: `Assessment graded: ${assessmentTitle}`,
          message: `Attempt #${attempt.attemptNumber} scored ${attempt.scorePercent}%.`,
          link: `/courses/${attempt.courseId}/assessments/${attempt.assessmentId}`,
          read: false,
          createdAt: new Date().toISOString(),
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
      isAuthenticated,
      authReady,
      activeRole,
      setActiveRole,
      user,
      accessToken,
      setAuthSession,
      signOut,
      updateProfile,
      notifications,
      unreadNotificationCount,
      markNotificationRead,
      markAllNotificationsRead,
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
      isAuthenticated,
      authReady,
      activeRole,
      setActiveRole,
      user,
      accessToken,
      setAuthSession,
      signOut,
      updateProfile,
      notifications,
      unreadNotificationCount,
      markNotificationRead,
      markAllNotificationsRead,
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

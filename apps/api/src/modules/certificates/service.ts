import crypto from "node:crypto";
import { conflict, notFound } from "../../lib/errors";
import { assertEnrolled } from "../../middleware/policy";
import type { InMemoryStore } from "../../lib/store";
import type { CertificateRecord } from "../../types/domain";

export class CertificatesService {
  constructor(private readonly store: InMemoryStore) {}

  checkEligibility(userId: string, courseId: string) {
    const course = this.store.courses.get(courseId);
    if (!course) {
      throw notFound("COURSE_NOT_FOUND", `Course "${courseId}" not found`);
    }

    const allLessons = course.topics.flatMap((t) => t.lessons);
    const completedCount = this.store.lessonProgress.filter(
      (p) => p.userId === userId && p.courseId === courseId,
    ).length;
    const allLessonsComplete =
      allLessons.length > 0 && completedCount >= allLessons.length;

    const courseAssessments = Array.from(this.store.assessments.values()).filter(
      (a) => a.courseId === courseId,
    );

    let bestScorePercent = 0;
    let passedRequiredAssessments = courseAssessments.length === 0;
    if (courseAssessments.length > 0) {
      passedRequiredAssessments = courseAssessments.every((a) => {
        const attempts =
          this.store.attempts.get(`${userId}:${a.id}`)?.filter((at) => at.status === "submitted") ?? [];
        const best = attempts.reduce((max, at) => Math.max(max, at.scorePercent ?? 0), 0);
        bestScorePercent = Math.max(bestScorePercent, best);
        return attempts.some((at) => at.passed === true);
      });
    } else if (allLessonsComplete) {
      bestScorePercent = 100;
    }

    const reasons: string[] = [];
    if (!allLessonsComplete) {
      reasons.push(`Complete all lessons (${completedCount}/${allLessons.length} done).`);
    }
    if (!passedRequiredAssessments) {
      reasons.push("Pass all required course assessments.");
    }

    return {
      courseId,
      courseCode: course.code,
      courseTitle: course.title,
      eligible: allLessonsComplete && passedRequiredAssessments,
      completedLessons: completedCount,
      totalLessons: allLessons.length,
      passedAssessments: passedRequiredAssessments,
      bestScorePercent,
      reasons,
    };
  }

  issue(userId: string, courseId: string): CertificateRecord {
    const existing = this.store.certificates.find(
      (c) => c.userId === userId && c.courseId === courseId && c.status === "issued",
    );
    if (existing) {
      return existing;
    }

    assertEnrolled(this.store, userId, courseId);

    const eligibility = this.checkEligibility(userId, courseId);
    if (!eligibility.eligible) {
      throw conflict(
        "NOT_ELIGIBLE",
        "Certificate cannot be issued until all course requirements are met",
        { reasons: eligibility.reasons },
      );
    }

    const user = this.store.users.get(userId);
    const now = new Date().toISOString();
    const codePart = crypto.randomBytes(3).toString("hex").toUpperCase();
    const cert: CertificateRecord = {
      id: `cert-${crypto.randomUUID().slice(0, 8)}`,
      userId,
      learnerName: user?.displayName ?? "EduSphere Learner",
      courseId: eligibility.courseId,
      courseCode: eligibility.courseCode,
      courseTitle: eligibility.courseTitle,
      issuedAt: now,
      verificationCode: `EDU-${eligibility.courseCode.replace(/[^A-Z0-9]/g, "")}-${codePart}`,
      scorePercent: eligibility.bestScorePercent,
      status: "issued",
    };

    this.store.certificates.unshift(cert);
    this.store.notifications.unshift({
      id: `ntf-${crypto.randomUUID().slice(0, 8)}`,
      userId,
      type: "certificate_issued",
      title: `Certificate issued: ${cert.courseTitle}`,
      message: `Verification code: ${cert.verificationCode}`,
      link: "/certificates",
      read: false,
      createdAt: now,
    });

    return cert;
  }

  listMine(userId: string): CertificateRecord[] {
    return this.store.certificates.filter((c) => c.userId === userId);
  }

  verify(code: string) {
    const normalized = code.trim().toUpperCase();
    const cert = this.store.certificates.find(
      (c) => c.verificationCode.toUpperCase() === normalized,
    );
    if (!cert) {
      throw notFound(
        "CERTIFICATE_NOT_FOUND",
        `No certificate matches verification code "${code}"`,
      );
    }
    return {
      valid: cert.status === "issued",
      status: cert.status,
      verificationCode: cert.verificationCode,
      learnerName: cert.learnerName,
      courseCode: cert.courseCode,
      courseTitle: cert.courseTitle,
      issuedAt: cert.issuedAt,
      scorePercent: cert.scorePercent,
    };
  }
}

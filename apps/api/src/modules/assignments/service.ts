import crypto from "node:crypto";
import { badRequest, notFound } from "../../lib/errors";
import type { InMemoryStore } from "../../lib/store";
import type { AssignmentSubmissionRecord, RubricScoreEntry } from "../../types/domain";

export class AssignmentsService {
  constructor(private readonly store: InMemoryStore) {}

  getAssignment(assignmentId: string, userId: string) {
    const assignment = this.store.assignments.get(assignmentId);
    if (!assignment) {
      throw notFound("ASSIGNMENT_NOT_FOUND", `Assignment "${assignmentId}" not found`);
    }
    const latestSubmission = Array.from(this.store.submissions.values())
      .filter((s) => s.assignmentId === assignmentId && s.userId === userId)
      .sort((a, b) => b.submittedAt.localeCompare(a.submittedAt))[0];

    return {
      ...assignment,
      latestSubmission: latestSubmission ?? null,
    };
  }

  submit(
    assignmentId: string,
    userId: string,
    input: {
      submissionText: string;
      fileName: string;
      fileType: string;
      fileSizeMb: number;
    },
  ): AssignmentSubmissionRecord {
    const assignment = this.store.assignments.get(assignmentId);
    if (!assignment) {
      throw notFound("ASSIGNMENT_NOT_FOUND", `Assignment "${assignmentId}" not found`);
    }
    const user = this.store.users.get(userId);
    const submission: AssignmentSubmissionRecord = {
      id: `sub-${crypto.randomUUID().slice(0, 8)}`,
      assignmentId: assignment.id,
      courseId: assignment.courseId,
      userId,
      learnerName: user?.displayName ?? "EduSphere Learner",
      submissionText: input.submissionText,
      fileName: input.fileName,
      fileType: input.fileType,
      fileSizeMb: input.fileSizeMb,
      status: "submitted",
      submittedAt: new Date().toISOString(),
    };
    this.store.submissions.set(submission.id, submission);
    return submission;
  }

  listQueue(statusFilter?: string) {
    return Array.from(this.store.submissions.values())
      .filter((s) => !statusFilter || s.status === statusFilter)
      .map((s) => {
        const assignment = this.store.assignments.get(s.assignmentId);
        const course = this.store.courses.get(s.courseId);
        return {
          ...s,
          assignmentTitle: assignment?.title ?? s.assignmentId,
          courseTitle: course?.title ?? s.courseId,
          maxPoints: assignment?.maxPoints ?? 100,
        };
      })
      .sort((a, b) => b.submittedAt.localeCompare(a.submittedAt));
  }

  grade(
    submissionId: string,
    assessorId: string,
    input: {
      rubricScores: RubricScoreEntry[];
      feedback: string;
      status: "graded" | "needs_revision";
    },
  ): AssignmentSubmissionRecord {
    const submission = this.store.submissions.get(submissionId);
    if (!submission) {
      throw notFound("SUBMISSION_NOT_FOUND", `Submission "${submissionId}" not found`);
    }
    const assignment = this.store.assignments.get(submission.assignmentId);
    if (!assignment) {
      throw notFound("ASSIGNMENT_NOT_FOUND", "Associated assignment not found");
    }

    const rubricMap = new Map(assignment.rubric.map((r) => [r.id, r]));
    let totalScore = 0;
    for (const entry of input.rubricScores) {
      const criterion = rubricMap.get(entry.criterionId);
      if (!criterion) {
        throw badRequest(
          "INVALID_RUBRIC_CRITERION",
          `Unknown rubric criterion "${entry.criterionId}"`,
        );
      }
      if (entry.pointsAwarded > criterion.maxPoints) {
        throw badRequest(
          "RUBRIC_SCORE_OUT_OF_RANGE",
          `Points for "${criterion.criterion}" cannot exceed ${criterion.maxPoints}`,
        );
      }
      totalScore += entry.pointsAwarded;
    }

    const now = new Date().toISOString();
    submission.rubricScores = input.rubricScores;
    submission.totalScore = totalScore;
    submission.feedback = input.feedback;
    submission.status = input.status;
    submission.gradedAt = now;
    submission.gradedBy = assessorId;

    this.store.notifications.unshift({
      id: `ntf-${crypto.randomUUID().slice(0, 8)}`,
      userId: submission.userId,
      type: "grade_posted",
      title: `Assignment graded: ${assignment.title}`,
      message: `Score: ${totalScore}/${assignment.maxPoints} (${input.status}).`,
      link: `/courses/${submission.courseId}/assignments/${submission.assignmentId}`,
      read: false,
      createdAt: now,
    });

    return submission;
  }
}

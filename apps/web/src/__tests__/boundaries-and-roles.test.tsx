import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { AppProvider } from "@/components/AppContext";
import { AdminReportsView } from "@/components/views/AdminReportsView";
import { AssessmentRunnerView } from "@/components/views/AssessmentRunnerView";
import { AuthorBuilderView } from "@/components/views/AuthorBuilderView";
import { LessonPlayerView } from "@/components/views/LessonPlayerView";

describe("Authorization, prerequisite, and assessment boundary UI behavior", () => {
  it("shows locked state and disables completion for a lesson with unmet prerequisites", () => {
    // cld-l3 depends on cld-l2, which is NOT completed in initial mock data.
    render(
      <AppProvider initialRole="Learner">
        <LessonPlayerView courseId="cloud-foundations" lessonId="cld-l3" />
      </AppProvider>,
    );

    expect(
      screen.getByRole("heading", { name: "Lesson Locked" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/This lock screen is a visual preview only/i),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /Mark Lesson Complete/i }),
    ).toBeDisabled();
  });

  it("gates Course Builder view for Learners and unlocks it for Course Authors", async () => {
    const user = userEvent.setup();
    render(
      <AppProvider initialRole="Learner">
        <AuthorBuilderView />
      </AppProvider>,
    );

    expect(
      screen.getByText(/Restricted View: Instructor \/ Course Author Builder/i),
    ).toBeInTheDocument();

    await user.click(
      screen.getByRole("button", { name: /Preview as Course Author/i }),
    );
    expect(
      screen.getByRole("heading", { name: "Course Builder" }),
    ).toBeInTheDocument();
  });

  it("gates Admin Reports view for Learners and shows cohort tables for Assessors", async () => {
    const user = userEvent.setup();
    render(
      <AppProvider initialRole="Learner">
        <AdminReportsView />
      </AppProvider>,
    );

    expect(
      screen.getByText(/Restricted View: Assessor \/ Admin Reporting/i),
    ).toBeInTheDocument();

    await user.click(
      screen.getByRole("button", { name: /Preview as Assessor/i }),
    );
    expect(
      screen.getByRole("heading", { name: /Assessor & Admin Reports/i }),
    ).toBeInTheDocument();
    expect(screen.getByText("Cohort Completion Summary")).toBeInTheDocument();
    expect(screen.getByText("Pending Submissions Queue")).toBeInTheDocument();
    expect(screen.getByText("Certificate Eligibility Overview")).toBeInTheDocument();
  });

  it("runs assessment, confirms submission, and shows safe receipt without answer keys", async () => {
    const user = userEvent.setup();
    render(
      <AppProvider initialRole="Learner">
        <AssessmentRunnerView
          courseId="cloud-foundations"
          assessmentId="cld-quiz-1"
        />
      </AppProvider>,
    );

    expect(screen.getByText(/Attempts remaining: 2 \/ 2/i)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /Start Assessment/i }));

    await user.click(
      screen.getByLabelText(/any healthy replica can serve requests/i),
    );
    await user.click(screen.getByRole("button", { name: /Submit Assessment/i }));
    await user.click(screen.getByRole("button", { name: /Confirm Submit/i }));

    expect(
      screen.getByText(/Attempt #1 Submitted/i),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Answer keys withheld for assessment integrity/i),
    ).toBeInTheDocument();
    expect(screen.getByText(/Attempts remaining: 1 \/ 2/i)).toBeInTheDocument();
  });
});

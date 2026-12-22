import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { AppProvider } from "@/components/AppContext";
import { AssignmentSubmissionView } from "@/components/views/AssignmentSubmissionView";
import { AuthorBuilderView } from "@/components/views/AuthorBuilderView";

describe("Client-side form validation (Zod)", () => {
  it("rejects empty or invalid assignment submission and accepts valid submission", async () => {
    const user = userEvent.setup();
    render(
      <AppProvider initialRole="Learner">
        <AssignmentSubmissionView
          courseId="cloud-foundations"
          assignmentId="cld-asg-1"
        />
      </AppProvider>,
    );

    // Submit empty form -> inline validation errors
    await user.click(screen.getByRole("button", { name: /Submit Assignment/i }));
    expect(
      screen.getByText(/Submission summary must be at least 20 characters/i),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Please provide a valid file name/i),
    ).toBeInTheDocument();

    // Fill valid values -> succeeds with Submitted status
    await user.type(
      screen.getByLabelText(/Submission Summary/i),
      "Completed resilience memo detailing timeout budgets, retry backoff, and AI outage fallbacks.",
    );
    await user.type(
      screen.getByLabelText(/File Name/i),
      "resilience-memo.pdf",
    );
    await user.click(screen.getByRole("button", { name: /Submit Assignment/i }));

    expect(
      screen.getByText(/Assignment submitted in demo mode/i),
    ).toBeInTheDocument();
    expect(screen.getByText("Submitted")).toBeInTheDocument();
  });

  it("validates invalid inputs in Course Builder Add Lesson modal and saves valid lessons", async () => {
    const user = userEvent.setup();
    render(
      <AppProvider initialRole="Course Author">
        <AuthorBuilderView />
      </AppProvider>,
    );

    await user.click(screen.getByRole("button", { name: /Add Lesson/i }));

    // Submit invalid empty fields
    await user.click(screen.getByRole("button", { name: /Save Lesson/i }));
    expect(
      screen.getByText(/Lesson title must be at least 4 characters/i),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Please provide a brief lesson summary/i),
    ).toBeInTheDocument();

    // Provide valid inputs -> lesson appears in hierarchy
    await user.type(
      screen.getByLabelText(/Lesson Title/i),
      "Circuit Breakers in Practice",
    );
    await user.type(
      screen.getByLabelText(/Summary/i),
      "How to isolate failing dependencies with bounded circuit breakers.",
    );
    await user.click(screen.getByRole("button", { name: /Save Lesson/i }));

    expect(
      screen.getByText("Circuit Breakers in Practice"),
    ).toBeInTheDocument();
  });

  it("validates invalid Add Assessment modal fields", async () => {
    const user = userEvent.setup();
    render(
      <AppProvider initialRole="Course Author">
        <AuthorBuilderView />
      </AppProvider>,
    );

    await user.click(screen.getByRole("button", { name: /Add Assessment/i }));
    const attemptsInput = screen.getByLabelText(/Max Attempts/i);
    await user.clear(attemptsInput);
    await user.type(attemptsInput, "9");
    await user.click(screen.getByRole("button", { name: /Save Assessment/i }));

    expect(
      screen.getByText(/Assessment title must be at least 5 characters/i),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Maximum allowed attempts is 5/i),
    ).toBeInTheDocument();
  });
});

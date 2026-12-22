import { useState } from "react";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { AiAssistantPanel } from "@/components/AiAssistantPanel";
import { INITIAL_COURSES } from "@/lib/mockData";

function AssistantHarness({
  initialEnabled = true,
  initialOutage = false,
  chunkDelayMs = 5,
}: {
  initialEnabled?: boolean;
  initialOutage?: boolean;
  chunkDelayMs?: number;
}) {
  const [aiEnabled, setAiEnabled] = useState(initialEnabled);
  const [simulateOutage, setSimulateOutage] = useState(initialOutage);
  const [open, setOpen] = useState(true);

  return (
    <div>
      <p>Core LMS Workflow Active</p>
      <AiAssistantPanel
        open={open}
        onClose={() => setOpen(false)}
        context={{
          surface: "lesson",
          label: "Stateless Services & Horizontal Scaling",
          courseId: "cloud-foundations",
          courseTitle: "Cloud Architecture Foundations",
          lessonId: "cld-l1",
          lessonTitle: "Stateless Services & Horizontal Scaling",
        }}
        courses={INITIAL_COURSES}
        aiEnabled={aiEnabled}
        onToggleAiEnabled={setAiEnabled}
        simulateOutage={simulateOutage}
        onToggleSimulateOutage={setSimulateOutage}
        chunkDelayMs={chunkDelayMs}
      />
    </div>
  );
}

describe("AI Study & Author Assistant UX & resilience", () => {
  it("streams a grounded mock response with citations, feedback, and correction", async () => {
    const user = userEvent.setup();
    render(<AssistantHarness chunkDelayMs={2} />);

    await user.type(
      screen.getByLabelText(/Ask the EduSphere assistant/i),
      "Why keep APIs stateless?",
    );
    await user.click(screen.getByRole("button", { name: /Send prompt/i }));

    await waitFor(
      () => {
        expect(screen.getByText("Source references")).toBeInTheDocument();
      },
      { timeout: 3000 },
    );

    expect(
      screen.getAllByText(/Stateless Services & Horizontal Scaling/i).length,
    ).toBeGreaterThan(0);

    // Thumbs down opens correction input -> save correction
    await user.click(screen.getByRole("button", { name: /Thumbs down/i }));
    await user.type(
      screen.getByLabelText(/Correction note/i),
      "Add note about Redis session TTL.",
    );
    await user.click(screen.getByRole("button", { name: /Save correction/i }));
    expect(
      screen.getByText(/Correction saved: Add note about Redis session TTL./i),
    ).toBeInTheDocument();
  });

  it("supports cancelling an in-flight streaming response via AbortController", async () => {
    const user = userEvent.setup();
    render(<AssistantHarness chunkDelayMs={80} />);

    await user.type(
      screen.getByLabelText(/Ask the EduSphere assistant/i),
      "Explain horizontal scaling trade-offs",
    );
    await user.click(screen.getByRole("button", { name: /Send prompt/i }));

    const cancelBtn = await screen.findByRole("button", { name: /Cancel/i });
    await user.click(cancelBtn);

    await waitFor(() => {
      expect(
        screen.getByText(/Generation stopped before completion/i),
      ).toBeInTheDocument();
    });
  });

  it("handles simulated provider outage gracefully with retry and preserves core LMS UI", async () => {
    const user = userEvent.setup();
    render(<AssistantHarness initialOutage chunkDelayMs={2} />);

    await user.type(
      screen.getByLabelText(/Ask the EduSphere assistant/i),
      "Summarize this lesson",
    );
    await user.click(screen.getByRole("button", { name: /Send prompt/i }));

    await waitFor(() => {
      expect(
        screen.getByText(/AI provider unavailable \(simulated outage\)/i),
      ).toBeInTheDocument();
    });
    expect(screen.getByRole("button", { name: /Retry/i })).toBeInTheDocument();
    expect(screen.getByText("Core LMS Workflow Active")).toBeInTheDocument();
  });

  it("degrades gracefully when AI assistant is toggled off", async () => {
    const user = userEvent.setup();
    render(<AssistantHarness initialEnabled />);

    await user.click(screen.getByLabelText(/AI Enabled/i));
    expect(screen.getByText("AI Assistant Disabled")).toBeInTheDocument();
    expect(
      screen.getByLabelText(/Ask the EduSphere assistant/i),
    ).toBeDisabled();
    expect(screen.getByText("Core LMS Workflow Active")).toBeInTheDocument();
  });
});

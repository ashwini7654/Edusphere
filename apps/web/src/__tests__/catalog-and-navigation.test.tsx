import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { AppProvider } from "@/components/AppContext";
import { AppShell } from "@/components/AppShell";
import { CourseCatalogView } from "@/components/views/CourseCatalogView";
import { DashboardView } from "@/components/views/DashboardView";

vi.mock("next/navigation", () => ({
  usePathname: () => "/courses",
}));

describe("Catalog, dashboard, and role-aware navigation", () => {
  it("renders Learner Dashboard with enrolled courses, deadlines, grades, and certificates", () => {
    render(
      <AppProvider initialRole="Learner">
        <DashboardView />
      </AppProvider>,
    );

    expect(
      screen.getByRole("heading", { name: /Welcome back to EduSphere/i }),
    ).toBeInTheDocument();
    expect(screen.getByText("Cloud Architecture Foundations")).toBeInTheDocument();
    expect(screen.getByText("Application Security & RBAC")).toBeInTheDocument();
    expect(screen.getByText("Upcoming Assignment Deadlines")).toBeInTheDocument();
    expect(screen.getByText("Recent Grades")).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Earned Certificates" }),
    ).toBeInTheDocument();
    expect(screen.getByText(/Demo \/ Sandbox Data/i)).toBeInTheDocument();
  });

  it("searches, filters, shows empty state, and enrolls in a course from the catalog", async () => {
    const user = userEvent.setup();
    render(
      <AppProvider initialRole="Learner">
        <CourseCatalogView />
      </AppProvider>,
    );

    // Filter by difficulty -> Advanced should show DAT-301
    await user.selectOptions(
      screen.getByLabelText("Difficulty"),
      "Advanced",
    );
    expect(
      screen.getByText("Learning Analytics & Retrieval Systems"),
    ).toBeInTheDocument();
    expect(
      screen.queryByText("Cloud Architecture Foundations"),
    ).not.toBeInTheDocument();

    // Enroll in DAT-301
    const enrollBtn = screen.getByRole("button", { name: /Enroll \(Demo\)/i });
    await user.click(enrollBtn);
    expect(screen.getByText("Open Course")).toBeInTheDocument();

    // Search that yields no matches -> explicit empty state
    await user.type(screen.getByLabelText("Search"), "zzznonexistent");
    expect(screen.getByText("No matching courses found")).toBeInTheDocument();

    // Reset filters brings published courses back
    await user.click(screen.getByRole("button", { name: /Reset filters/i }));
    expect(screen.getByText("Cloud Architecture Foundations")).toBeInTheDocument();
  });

  it("adapts sidebar links when switching active roles", async () => {
    const user = userEvent.setup();
    render(
      <AppProvider initialRole="Learner">
        <AppShell>
          <div>Child content</div>
        </AppShell>
      </AppProvider>,
    );

    // Learner should not see Course Builder or Reports & Queue
    expect(
      screen.queryByRole("link", { name: /Course Builder/i }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: /Reports & Queue/i }),
    ).not.toBeInTheDocument();

    // Switch to Course Author -> sees Course Builder
    await user.selectOptions(
      screen.getByLabelText("Switch active role"),
      "Course Author",
    );
    expect(
      screen.getByRole("link", { name: /Course Builder/i }),
    ).toBeInTheDocument();

    // Switch to Assessor -> sees Reports & Queue
    await user.selectOptions(
      screen.getByLabelText("Switch active role"),
      "Assessor",
    );
    expect(
      screen.getByRole("link", { name: /Reports & Queue/i }),
    ).toBeInTheDocument();
  });
});

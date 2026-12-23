import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { AppProvider } from "@/components/AppContext";
import { CertificatesView } from "@/components/views/CertificatesView";
import { LoginView } from "@/components/views/LoginView";
import { SignupView } from "@/components/views/SignupView";

const pushMock = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: pushMock }),
  usePathname: () => "/login",
}));

describe("Auth pages and certificates gallery", () => {
  it("validates login form and shows demo accounts toggle", async () => {
    const user = userEvent.setup();
    render(
      <AppProvider>
        <LoginView />
      </AppProvider>,
    );

    await user.click(screen.getByRole("button", { name: /^Sign in$/i }));
    expect(screen.getByText(/Enter a valid email address/i)).toBeInTheDocument();
    expect(screen.getByText(/Password is required/i)).toBeInTheDocument();

    // Expand subtle demo accounts helper
    await user.click(
      screen.getByRole("button", { name: /Local demo accounts/i }),
    );
    expect(screen.getByText("learner@edusphere.local")).toBeInTheDocument();
  });

  it("validates signup password strength and confirmation match", async () => {
    const user = userEvent.setup();
    render(
      <AppProvider>
        <SignupView />
      </AppProvider>,
    );

    await user.type(screen.getByLabelText(/Full name/i), "Samira Rao");
    await user.type(screen.getByLabelText(/Email address/i), "samira@example.com");
    await user.type(screen.getByLabelText(/^Password$/i), "StrongPass!99");
    await user.type(screen.getByLabelText(/Confirm password/i), "Mismatch!99");

    expect(screen.getByText("Strong")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /Create account/i }));
    expect(screen.getByText(/Passwords do not match/i)).toBeInTheDocument();
  });

  it("renders earned certificates and verifies a valid code", async () => {
    const user = userEvent.setup();
    render(
      <AppProvider>
        <CertificatesView />
      </AppProvider>,
    );

    expect(
      screen.getByRole("heading", { name: "Certificates" }),
    ).toBeInTheDocument();
    expect(screen.getByText("EDU-DEMO-9042-K7")).toBeInTheDocument();

    await user.type(
      screen.getByLabelText(/Verification code/i),
      "EDU-DEMO-9042-K7",
    );
    await user.click(screen.getByRole("button", { name: /^Verify$/i }));
    expect(
      screen.getByText(/Certificate record verified/i),
    ).toBeInTheDocument();
  });
});

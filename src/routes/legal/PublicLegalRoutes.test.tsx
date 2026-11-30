import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import App from "@/App";

describe("Public legal routes", () => {
  beforeEach(() => {
    vi.stubEnv("VITE_API_MODE", "mock");
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllEnvs();
    window.history.replaceState(null, "", "/");
  });

  it.each([
    ["/privacy-policy", "Privacy Policy", "Your rights and how to contact us"],
    ["/terms-of-use", "Terms of Use", "Account access and responsibilities"],
  ])("opens %s directly while signed out", async (path, title, section) => {
    window.history.replaceState(null, "", path);
    render(<App />);

    const heading = await screen.findByRole("heading", {
      level: 1,
      name: title,
    });
    const main = within(screen.getByRole("main"));
    expect(main.getAllByRole("heading", { level: 1 })).toEqual([heading]);
    expect(main.getByRole("heading", { level: 2, name: section })).toBeTruthy();
    expect(main.getByText("Draft for review.")).toBeTruthy();
    expect(document.title).toBe(`${title} | SAAIS`);
    expect(
      main
        .getByRole("link", { name: "23-1-01457@vsu.edu.ph" })
        .getAttribute("href"),
    ).toBe("mailto:23-1-01457@vsu.edu.ph");
    expect(window.location.pathname).toBe(path);
  });

  it.each(["/student", "/settings"])(
    "redirects signed-out visits to %s to sign-in",
    async (path) => {
      window.history.replaceState(null, "", path);
      render(<App />);

      expect(
        await screen.findByRole("button", { name: "Sign in" }),
      ).toBeTruthy();
      expect(window.location.pathname).toBe("/login");
    },
  );
});

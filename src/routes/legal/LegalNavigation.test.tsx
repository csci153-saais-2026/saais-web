import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import App from "@/App";

describe.each([
  { entryPath: "/", returnLink: "SAAIS home" },
  { entryPath: "/login", returnLink: "Sign in" },
])("Legal navigation from $entryPath", ({ entryPath, returnLink }) => {
  beforeEach(() => {
    vi.stubEnv("VITE_API_MODE", "mock");
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllEnvs();
    window.history.replaceState(null, "", "/");
  });

  it.each([
    ["Privacy Policy", "/privacy-policy"],
    ["Terms of Use", "/terms-of-use"],
  ])("opens %s and returns to the entry page", async (title, path) => {
    window.history.replaceState(null, "", entryPath);
    render(<App />);

    const entryLinks =
      entryPath === "/"
        ? await screen.findByRole("contentinfo")
        : await screen.findByRole("navigation", { name: "Legal information" });
    const link = within(entryLinks).getByRole("link", { name: title });
    expect(link.getAttribute("href")).toBe(path);
    fireEvent.click(link);

    const heading = await screen.findByRole("heading", {
      level: 1,
      name: title,
    });
    expect(window.location.pathname).toBe(path);
    await waitFor(() => expect(document.activeElement).toBe(heading));

    const legalNav = screen.getByRole("navigation", {
      name: "SAAIS navigation",
    });
    fireEvent.click(within(legalNav).getByRole("link", { name: returnLink }));

    expect(await screen.findByRole("link", { name: title })).toBeTruthy();
    expect(window.location.pathname).toBe(entryPath);
  });
});

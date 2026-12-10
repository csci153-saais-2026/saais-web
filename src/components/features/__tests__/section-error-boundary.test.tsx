import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SectionErrorBoundary } from "@/components/features/section-error-boundary";

let shouldThrow = true;

function Flaky() {
  if (shouldThrow) throw new Error("average_gwa is null");
  return <p>Report loaded</p>;
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  shouldThrow = true;
});

describe("SectionErrorBoundary", () => {
  it("contains a rendering error and keeps sibling content on screen", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    render(
      <>
        <h1>Faculty reports</h1>
        <SectionErrorBoundary label="faculty reports page">
          <Flaky />
        </SectionErrorBoundary>
      </>,
    );
    expect(screen.getByRole("alert").textContent).toContain(
      "The faculty reports page could not be displayed.",
    );
    expect(
      screen.getByRole("heading", { name: "Faculty reports" }),
    ).toBeTruthy();
  });

  it("re-renders the section and calls onRetry when Try again is pressed", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const onRetry = vi.fn();
    render(
      <SectionErrorBoundary label="faculty reports page" onRetry={onRetry}>
        <Flaky />
      </SectionErrorBoundary>,
    );
    shouldThrow = false;
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(screen.getByText("Report loaded")).toBeTruthy();
    expect(screen.queryByRole("alert")).toBeNull();
    expect(onRetry).toHaveBeenCalledOnce();
  });
});

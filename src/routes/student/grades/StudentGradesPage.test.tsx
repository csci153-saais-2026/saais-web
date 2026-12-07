import { afterEach, describe, expect, it, vi } from "vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { apiClient, type ApiSchema } from "@/lib/api";
import {
  StudentGradesPage,
  StudentGradesView,
  type TermGradesSection,
} from "./StudentGradesPage";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const mockTerms: TermGradesSection[] = [
  {
    school_term_id: "term-2",
    school_year: "2025 - 2026",
    term_type: "1st Semester",
    chronological_key: 20251,
    gwa: 1.75,
    is_locked: false,
    attempts: [
      {
        id: "att-1",
        student_id: "stu-1",
        course_offering_id: "off-1",
        code: "CSIT 103",
        title: "Data Structures and Algorithms",
        recorded_status: "passed",
        midterm_status: "graded",
        midterm_grade: 1.75,
        final_grade: 1.75,
        inc_deadline: null,
        units_attempted: 4,
        revision: 1,
        completion_grade: null,
        effective_status: "passed",
        gwa_grade: 1.75,
        is_lapsed_inc: false,
        is_repeated: false,
        counts_toward_cumulative_gwa: true,
      },
      {
        id: "att-2",
        student_id: "stu-1",
        course_offering_id: "off-2",
        code: "CSci 102",
        title: "Discrete Structures I",
        recorded_status: "inc",
        midterm_status: "graded",
        midterm_grade: 2,
        final_grade: null,
        inc_deadline: "2026-10-26",
        units_attempted: 3,
        revision: 1,
        completion_grade: null,
        effective_status: "inc",
        gwa_grade: null,
        is_lapsed_inc: false,
        is_repeated: false,
        counts_toward_cumulative_gwa: false,
      },
    ],
  },
  {
    school_term_id: "term-1",
    school_year: "2024 - 2025",
    term_type: "2nd Semester",
    chronological_key: 20242,
    gwa: 5.0,
    is_locked: true,
    attempts: [
      {
        id: "att-3",
        student_id: "stu-1",
        course_offering_id: "off-3",
        code: "Math 21",
        title: "Calculus",
        recorded_status: "inc",
        midterm_status: "graded",
        midterm_grade: 2.5,
        final_grade: null,
        inc_deadline: "2025-12-01",
        units_attempted: 3,
        revision: 1,
        completion_grade: null,
        effective_status: "failed",
        gwa_grade: 5,
        is_lapsed_inc: true,
        is_repeated: false,
        counts_toward_cumulative_gwa: true,
      },
    ],
  },
];

const mockFlags: ApiSchema<"GradeFlag">[] = [
  {
    id: "flag-1",
    student_id: "stu-1",
    attempt_id: "att-1",
    reported_stage: "final",
    reported_grade_text: "1.75",
    issue_type: "incorrect_grade",
    details: "Class record showed 1.50.",
    status: "open",
    created_at: "2026-09-10T08:00:00Z",
    updated_at: "2026-09-10T08:00:00Z",
  },
];

describe("StudentGradesView", () => {
  it("renders term GWA, lock states, INC deadline, distinct INC vs INC lapsed, and GradeFlagsListDialog", () => {
    render(<StudentGradesView terms={mockTerms} flags={mockFlags} />);

    expect(screen.getByText(/Term GWA 1\.75.*Open term/)).toBeTruthy();
    expect(screen.getByText(/Term GWA 5\.00.*Locked term/)).toBeTruthy();
    expect(screen.getByText("Due 26 Oct 2026")).toBeTruthy();
    expect(screen.getAllByText("INC").length).toBeGreaterThanOrEqual(2);
    expect(screen.getAllByText("INC lapsed").length).toBeGreaterThanOrEqual(1);

    const flaggedBtn = screen.getByRole("button", { name: "Flagged" });
    expect(flaggedBtn.getAttribute("aria-pressed")).toBe("true");

    fireEvent.click(screen.getByRole("button", { name: "View Grade Flags" }));
    expect(screen.getByText("Grade flags")).toBeTruthy();
    expect(screen.getByText("Class record showed 1.50.")).toBeTruthy();
    expect(screen.getByText("Under review")).toBeTruthy();
  });

  it("submits FlagGradeDialog and invokes onCreateFlag", async () => {
    const onCreateFlag = vi.fn().mockResolvedValue(undefined);
    render(
      <StudentGradesView
        terms={mockTerms}
        flags={[]}
        onCreateFlag={onCreateFlag}
      />,
    );

    const flagButtons = screen.getAllByRole("button", { name: "Flag Grade" });
    fireEvent.click(flagButtons[0]);

    expect(screen.getByText("Flag a grade")).toBeTruthy();
    const detailsInput = screen.getByLabelText("Details");
    fireEvent.change(detailsInput, {
      target: { value: "Final grade should be 1.50." },
    });

    fireEvent.click(screen.getByRole("button", { name: "Submit flag" }));

    await waitFor(() => {
      expect(onCreateFlag).toHaveBeenCalledWith(
        expect.objectContaining({
          attempt_id: "att-1",
          issue_type: "incorrect_grade",
          details: "Final grade should be 1.50.",
        }),
      );
    });
  });

  it("renders Repeated statusNote and maps midterm-only attempt to FlagGradeDialog payload", async () => {
    const onCreateFlag = vi.fn().mockResolvedValue(undefined);
    const midtermOnlyTerms: TermGradesSection[] = [
      {
        school_term_id: "term-midterm",
        school_year: "2025 - 2026",
        term_type: "2nd Semester",
        chronological_key: 20252,
        gwa: null,
        is_locked: false,
        attempts: [
          {
            id: "att-midterm-only",
            student_id: "stu-1",
            course_offering_id: "off-mid",
            code: "CSci 110",
            title: "Operating Systems",
            recorded_status: "currently_enrolled" as never,
            midterm_status: "graded",
            midterm_grade: 2.25,
            final_grade: null,
            inc_deadline: null,
            units_attempted: 3,
            revision: 1,
            completion_grade: null,
            effective_status: "currently_enrolled",
            gwa_grade: null,
            is_lapsed_inc: false,
            is_repeated: true,
            counts_toward_cumulative_gwa: false,
          },
        ],
      },
    ];

    render(
      <StudentGradesView
        terms={midtermOnlyTerms}
        flags={[]}
        onCreateFlag={onCreateFlag}
      />,
    );

    expect(screen.getByText("Repeated")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Flag Grade" }));

    const recordedInput = screen.getByLabelText(
      "Recorded grade",
    ) as HTMLInputElement;
    expect(recordedInput.value).toBe("mid 2.25");

    fireEvent.change(screen.getByLabelText("Details"), {
      target: { value: "Midterm grade should be 2.00." },
    });
    fireEvent.click(screen.getByRole("button", { name: "Submit flag" }));

    await waitFor(() => {
      expect(onCreateFlag).toHaveBeenCalledWith(
        expect.objectContaining({
          attempt_id: "att-midterm-only",
          reported_stage: "midterm",
          reported_grade_text: "mid 2.25",
          details: "Midterm grade should be 2.00.",
        }),
      );
    });
  });
});

describe("StudentGradesPage", () => {
  it("shows Loading... while pending, Try again on error, and recovers on retry", async () => {
    let callCount = 0;
    vi.spyOn(apiClient, "GET").mockImplementation((path: string) => {
      if (path === "/functions/v1/students/{student_id}/grades") {
        callCount += 1;
        if (callCount === 1) {
          return Promise.reject(new Error("Network error")) as never;
        }
        return Promise.resolve({
          data: mockTerms,
          response: new Response(),
        }) as never;
      }
      return Promise.resolve({
        data: [],
        response: new Response(),
      }) as never;
    });

    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(
      <QueryClientProvider client={queryClient}>
        <StudentGradesPage studentId="stu-1" />
      </QueryClientProvider>,
    );

    expect(document.querySelector("[skullet-status]")?.textContent).toBe(
      "Loading...",
    );

    const retryBtn = await screen.findByRole("button", { name: "Try again" });
    fireEvent.click(retryBtn);

    await waitFor(() => {
      expect(screen.getByText(/2025 - 2026 · 1st Semester/)).toBeTruthy();
    });
  });

  it("submits a grade flag via useCreateGradeFlag and invalidates grade-flags and academic-summary queries", async () => {
    vi.spyOn(apiClient, "GET").mockImplementation((path: string) => {
      if (path === "/functions/v1/students/{student_id}/grades") {
        return Promise.resolve({
          data: mockTerms,
          response: new Response(),
        }) as never;
      }
      return Promise.resolve({
        data: [],
        response: new Response(),
      }) as never;
    });

    const postSpy = vi.spyOn(apiClient, "POST").mockResolvedValue({
      data: {
        id: "flag-new",
        attempt_id: "att-1",
        student_id: "stu-1",
        reported_stage: "final",
        reported_grade_text: "2.00",
        issue_type: "incorrect_grade",
        details: "Final grade should be 1.50.",
        status: "open",
        resolution_notes: null,
        resolved_by: null,
        resolved_at: null,
        created_at: "2026-01-12T08:00:00Z",
        updated_at: "2026-01-12T08:00:00Z",
      },
      response: new Response(),
    } as never);

    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");

    render(
      <QueryClientProvider client={queryClient}>
        <StudentGradesPage studentId="stu-1" />
      </QueryClientProvider>,
    );

    const flagButtons = await screen.findAllByRole("button", {
      name: "Flag Grade",
    });
    fireEvent.click(flagButtons[0]);

    fireEvent.change(screen.getByLabelText("Details"), {
      target: { value: "Final grade should be 1.50." },
    });
    fireEvent.click(screen.getByRole("button", { name: "Submit flag" }));

    await waitFor(() => {
      expect(postSpy).toHaveBeenCalledWith(
        "/functions/v1/students/{student_id}/grade-flags",
        expect.objectContaining({
          params: { path: { student_id: "stu-1" } },
        }),
      );
    });

    await waitFor(() => {
      expect(invalidateSpy).toHaveBeenCalledWith({
        queryKey: ["student", "stu-1", "grade-flags"],
      });
      expect(invalidateSpy).toHaveBeenCalledWith({
        queryKey: ["student", "stu-1", "academic-summary"],
      });
    });
  });

  it("clears a failed flag submission when the dialog is closed and reopened", async () => {
    vi.spyOn(apiClient, "GET").mockImplementation(
      (path: string) =>
        Promise.resolve({
          data:
            path === "/functions/v1/students/{student_id}/grades"
              ? mockTerms
              : [],
          response: new Response(),
        }) as never,
    );
    vi.spyOn(apiClient, "POST").mockRejectedValue(
      new Error("The grade flag could not be submitted."),
    );
    const queryClient = new QueryClient({
      defaultOptions: {
        queries: { retry: false },
        mutations: { retry: false },
      },
    });
    render(
      <QueryClientProvider client={queryClient}>
        <StudentGradesPage studentId="stu-1" />
      </QueryClientProvider>,
    );

    fireEvent.click(
      (await screen.findAllByRole("button", { name: "Flag Grade" }))[0],
    );
    fireEvent.change(screen.getByLabelText("Details"), {
      target: { value: "Final grade should be 1.50." },
    });
    fireEvent.click(screen.getByRole("button", { name: "Submit flag" }));
    expect(
      await screen.findByText("The grade flag could not be submitted."),
    ).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    fireEvent.click(screen.getAllByRole("button", { name: "Flag Grade" })[0]);
    await screen.findByRole("dialog");
    expect(
      screen.queryByText("The grade flag could not be submitted."),
    ).toBeNull();
  });
});

import { describe, expect, it } from "vitest";
import type { ApiSchema } from "@/lib/api";
import {
  buildFacultyDepartmentReport,
  computeGradeDistribution,
  formatGwa,
} from "./build-faculty-report";

const emptyFacultyReport = {
  faculty_id: "faculty-1",
  total_students: 0,
  average_gwa: null,
  department_summaries: [
    {
      department_id: "department-1",
      department_name: "Computer Science",
      student_count: 0,
      average_gwa: null,
      at_risk_count: 0,
    },
  ],
  computed_at: "2026-12-05T00:00:00Z",
} as ApiSchema<"FacultyReport">;

const facultyDepartment = {
  id: "department-1",
  faculty_id: "faculty-1",
  code: "DCST",
  name: "Computer Science",
} as ApiSchema<"Department">;

describe("formatGwa", () => {
  it("formats numbers to two decimals and missing values as N/A", () => {
    expect(formatGwa(1.756)).toBe("1.76");
    expect(formatGwa(null)).toBe("N/A");
    expect(formatGwa(undefined)).toBe("N/A");
    expect(formatGwa(Number.NaN)).toBe("N/A");
  });
});

describe("buildFacultyDepartmentReport with no grade data", () => {
  it.each(["All departments", "DCST"])(
    "shows N/A instead of throwing when every average is null (%s)",
    (selectedDepartment) => {
      const report = buildFacultyDepartmentReport({
        selectedDepartment,
        facultyReport: emptyFacultyReport,
        departments: [facultyDepartment],
        rosterItems: [],
        attemptResults: [],
      });
      expect(report.meanGwa).toBe("N/A");
      expect(report.students).toBe(0);
      expect(report.withDeficiencies).toBe(0);
      expect(report.batchRows).toEqual([]);
      expect(report.bands.every((band) => band.percent === 0)).toBe(true);
    },
  );

  it("falls back to the roster mean when the faculty average is null", () => {
    const report = buildFacultyDepartmentReport({
      selectedDepartment: "All departments",
      facultyReport: emptyFacultyReport,
      departments: [facultyDepartment],
      rosterItems: [
        { student_id: "student-1", gwa: 1.5, entry_year: 2024 },
        { student_id: "student-2", gwa: 2, entry_year: 2024 },
        { student_id: "student-3", gwa: null, entry_year: 2024 },
      ] as ApiSchema<"StudentRosterItem">[],
      attemptResults: [],
    });
    expect(report.meanGwa).toBe("1.75");
  });

  it("does not show non-finite GWA values in cohort details", () => {
    const report = buildFacultyDepartmentReport({
      selectedDepartment: "All departments",
      facultyReport: emptyFacultyReport,
      departments: [facultyDepartment],
      rosterItems: [
        {
          student_id: "student-1",
          gwa: Number.NaN,
          entry_year: 2024,
          curriculum_label: "BSCS",
        },
        {
          student_id: "student-2",
          gwa: Number.POSITIVE_INFINITY,
          entry_year: 2024,
          curriculum_label: "BSCS",
        },
        {
          student_id: "student-3",
          gwa: 1.5,
          entry_year: 2024,
          curriculum_label: "BSCS",
        },
      ] as ApiSchema<"StudentRosterItem">[],
      attemptResults: [],
    });
    expect(
      report.cohortSamples["2024::BSCS"].map((student) => student.gwa),
    ).toEqual(["N/A", "N/A", "1.50"]);
  });
});

const attempt = (
  id: string,
  values: Partial<ApiSchema<"AttemptResult">>,
): ApiSchema<"AttemptResult"> =>
  ({
    id,
    student_id: "student-1",
    course_offering_id: `offering-${id}`,
    recorded_status: "graded",
    midterm_grade: null,
    final_grade: null,
    completion_grade: null,
    effective_status: "graded",
    is_lapsed_inc: false,
    units_attempted: 3,
    revision: 1,
    is_repeated: false,
    counts_toward_cumulative_gwa: true,
    gwa_grade: null,
    ...values,
  }) as ApiSchema<"AttemptResult">;

describe("computeGradeDistribution", () => {
  it("excludes ungraded enrollments from the eligible population", () => {
    const bands = computeGradeDistribution(
      [
        attempt("graded", { final_grade: 1.25 }),
        attempt("enrolled", { effective_status: "enrolled" as never }),
      ],
      new Set(["student-1"]),
    );
    expect(bands[0].percent).toBe(100);
    expect(bands[0].detail).toBe("1 grades");
  });

  it("includes INC, DR, NA, and graded attempts in the distribution", () => {
    const bands = computeGradeDistribution(
      [
        attempt("grade", { final_grade: 2 }),
        attempt("inc", { effective_status: "inc" }),
        attempt("dr", { effective_status: "dr" }),
        attempt("na", { effective_status: "na" }),
        attempt("lapsed", { is_lapsed_inc: true }),
      ],
      new Set(["student-1"]),
    );
    expect(bands[1].percent).toBe(20);
    expect(bands[4].percent).toBe(80);
    expect(bands[4].detail).toBe("4 grades");
  });
});

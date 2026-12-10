import { useQuery } from "@tanstack/react-query";
import { apiClient, unwrapApiResult, type ApiSchema } from "@/lib/api";
import {
  readAllCourses,
  readAllCurriculumPairEquivalences,
  readAllCurriculumTermCourses,
  readAllCurriculumTerms,
  readAllCurriculumTransferRequests,
  readAllCurriculumVersions,
  readAllDepartments,
  readAllPrograms,
} from "@/lib/api/catalog";
import { useDepartmentHeadQueryKey } from "../shared/use-dh-query-key";

export type CurriculumVersionStatus = ApiSchema<"CurriculumVersionStatus">;
export type CurriculumSemester = "Semester 1" | "Semester 2" | "Midyear";
export type CurriculumSlotType =
  "Required course" | "Elective slot" | "GE slot";

export const CURRICULUM_SEMESTERS: CurriculumSemester[] = [
  "Semester 1",
  "Semester 2",
  "Midyear",
];

export interface CurriculumCourseSlot {
  id: string;
  courseId: string | null;
  slotLabel: string | null;
  courseOrSlot: string;
  requiredUnits: number;
  type: CurriculumSlotType;
  hasAcademicHistory?: boolean;
}

export interface CurriculumTermBlock {
  id: string;
  year: number;
  sem: CurriculumSemester;
  rows: CurriculumCourseSlot[];
}

export interface CurriculumVersionRecord {
  id: string;
  programId: string;
  departmentId: string;
  /** Program code, e.g. BSCS. */
  prog: string;
  /** Version label without the program code, e.g. "2024-2025 v1". */
  year: string;
  units: number;
  enrolled: number;
  from: string;
  status: CurriculumVersionStatus;
  terms: CurriculumTermBlock[];
  references?: ("curriculum transfer requests" | "course equivalence rules")[];
}

export interface CurriculaData {
  versions: CurriculumVersionRecord[];
  programs: { id: string; code: string; departmentId: string }[];
  departments: { id: string; name: string }[];
  courses: {
    id: string;
    departmentId: string;
    code: string;
    title: string;
    status: string;
  }[];
}

const KEY = ["department-head", "curricula"] as const;
const sequenceOf = (sem: CurriculumSemester) =>
  CURRICULUM_SEMESTERS.indexOf(sem) + 1;
const semesterOf = (sequence: number): CurriculumSemester =>
  CURRICULUM_SEMESTERS[sequence - 1] ?? "Semester 1";

const SLOT_TYPE_LABEL: Partial<
  Record<ApiSchema<"CurriculumSlotType">, CurriculumSlotType>
> = { elective: "Elective slot", ge: "GE slot" };
const SLOT_TYPE_API: Record<
  CurriculumSlotType,
  ApiSchema<"CurriculumSlotType">
> = {
  "Required course": "required",
  "Elective slot": "elective",
  "GE slot": "ge",
};

async function getCurricula(): Promise<CurriculaData> {
  const [
    versions,
    programs,
    terms,
    slots,
    courses,
    departments,
    transfers,
    pairs,
  ] = await Promise.all([
    readAllCurriculumVersions(),
    readAllPrograms(),
    readAllCurriculumTerms(),
    readAllCurriculumTermCourses(),
    readAllCourses(),
    readAllDepartments(),
    readAllCurriculumTransferRequests(),
    readAllCurriculumPairEquivalences(),
  ]);
  const records = versions.map((version): CurriculumVersionRecord => {
    const program = programs.find((item) => item.id === version.program_id);
    const code = program?.code ?? "Program";
    const references: NonNullable<CurriculumVersionRecord["references"]> = [];
    if (
      transfers.some(
        (item) =>
          item.from_curriculum_version_id === version.id ||
          item.to_curriculum_version_id === version.id,
      )
    )
      references.push("curriculum transfer requests");
    if (
      pairs.some(
        (item) =>
          item.from_curriculum_version_id === version.id ||
          item.to_curriculum_version_id === version.id,
      )
    )
      references.push("course equivalence rules");
    return {
      id: version.id,
      programId: version.program_id,
      departmentId: program?.department_id ?? "",
      prog: code,
      year: version.version_label.startsWith(`${code} `)
        ? version.version_label.slice(code.length + 1)
        : version.version_label,
      units: version.total_units,
      enrolled: version.enrolled_student_count ?? 0,
      from: version.effective_start,
      status: version.status,
      references: references.length ? references : undefined,
      terms: terms
        .filter((term) => term.curriculum_version_id === version.id)
        .sort(
          (a, b) =>
            a.year_level - b.year_level || a.term_sequence - b.term_sequence,
        )
        .map((term): CurriculumTermBlock => ({
          id: term.id,
          year: term.year_level,
          sem: semesterOf(term.term_sequence),
          rows: slots
            .filter((slot) => slot.curriculum_term_id === term.id)
            .map((slot): CurriculumCourseSlot => {
              const course = courses.find((item) => item.id === slot.course_id);
              return {
                id: slot.id,
                courseId: slot.course_id,
                slotLabel: slot.slot_label ?? null,
                courseOrSlot: course
                  ? `${course.code} — ${course.title}`
                  : (slot.slot_label ?? "Unnamed slot"),
                requiredUnits: slot.nominal_units,
                type:
                  (slot.slot_type && SLOT_TYPE_LABEL[slot.slot_type]) ||
                  "Required course",
              };
            }),
        })),
    };
  });
  return {
    versions: records,
    programs: programs.map((program) => ({
      id: program.id,
      code: program.code,
      departmentId: program.department_id,
    })),
    departments: departments
      .map((department) => ({ id: department.id, name: department.name }))
      .sort((a, b) => a.name.localeCompare(b.name)),
    courses: courses.map((course) => ({
      id: course.id,
      departmentId: course.department_id,
      code: course.code,
      title: course.title,
      status: course.status,
    })),
  };
}

export const useCurricula = () => {
  return useQuery({
    queryKey: useDepartmentHeadQueryKey(KEY),
    queryFn: getCurricula,
  });
};

export type CreateCurriculumVersionInput = {
  programId: string;
  label: string;
  start: string;
  status: CurriculumVersionStatus;
  cloneFromVersionId?: string;
};

export async function createCurriculumVersion(
  input: CreateCurriculumVersionInput,
) {
  const created = unwrapApiResult(
    await apiClient.POST("/functions/v1/catalog/curriculum_version", {
      body: {
        program_id: input.programId,
        version_label: input.label,
        effective_start: input.start,
        ...(input.cloneFromVersionId
          ? { clone_from_version_id: input.cloneFromVersionId }
          : {}),
      },
    }),
  );
  if (input.status !== "draft") {
    unwrapApiResult(
      await apiClient.PATCH("/functions/v1/catalog/curriculum_version/{id}", {
        params: { path: { id: created.id } },
        body: { status: input.status },
      }),
    );
  }
  return created;
}

export type UpdateCurriculumVersionInput = Omit<
  CreateCurriculumVersionInput,
  "programId" | "cloneFromVersionId" | "status"
> & {
  /** Set only when the user changes it. */
  status?: CurriculumVersionStatus;
};

export async function updateCurriculumVersion(
  id: string,
  input: UpdateCurriculumVersionInput,
) {
  return unwrapApiResult(
    await apiClient.PATCH("/functions/v1/catalog/curriculum_version/{id}", {
      params: { path: { id } },
      body: {
        version_label: input.label,
        effective_start: input.start,
        ...(input.status ? { status: input.status } : {}),
      },
    }),
  );
}

export async function deleteCurriculumVersion(id: string) {
  return unwrapApiResult(
    await apiClient.DELETE("/functions/v1/catalog/curriculum_version/{id}", {
      params: { path: { id } },
    }),
  );
}

export async function createCurriculumTerm(
  versionId: string,
  year: number,
  sem: CurriculumSemester,
) {
  return unwrapApiResult(
    await apiClient.POST("/functions/v1/catalog/curriculum_term", {
      body: {
        curriculum_version_id: versionId,
        year_level: year,
        term_sequence: sequenceOf(sem),
        slots: [],
      },
    }),
  );
}

export async function updateCurriculumTerm(
  id: string,
  year: number,
  sem: CurriculumSemester,
) {
  return unwrapApiResult(
    await apiClient.PATCH("/functions/v1/catalog/curriculum_term/{id}", {
      params: { path: { id } },
      body: { year_level: year, term_sequence: sequenceOf(sem) },
    }),
  );
}

export async function deleteCurriculumTerm(id: string) {
  return unwrapApiResult(
    await apiClient.DELETE("/functions/v1/catalog/curriculum_term/{id}", {
      params: { path: { id } },
    }),
  );
}

export type CurriculumSlotInput = {
  /** Required for fixed courses; ignored for elective slots. */
  courseId: string;
  /** Required for elective slots; ignored for fixed courses. */
  label: string;
  units: number;
  type: CurriculumSlotType;
};

// Matches curriculum_slot_shape_valid: an elective slot has a label and no
// course; a fixed course has a course and no label.
function slotBody({ courseId, label, units, type }: CurriculumSlotInput) {
  const elective = type === "Elective slot";
  return {
    course_id: elective ? null : courseId,
    slot_label: elective ? label.trim() : null,
    nominal_units: units,
    slot_type: SLOT_TYPE_API[type],
    is_elective_slot: elective,
  };
}

export async function createCurriculumSlot(
  termId: string,
  slot: CurriculumSlotInput,
) {
  return unwrapApiResult(
    await apiClient.POST("/functions/v1/catalog/curriculum_term_course", {
      body: { curriculum_term_id: termId, ...slotBody(slot) },
    }),
  );
}

export async function updateCurriculumSlot(
  id: string,
  slot: CurriculumSlotInput,
) {
  return unwrapApiResult(
    await apiClient.PATCH("/functions/v1/catalog/curriculum_term_course/{id}", {
      params: { path: { id } },
      body: slotBody(slot),
    }),
  );
}

export async function deleteCurriculumSlot(id: string) {
  return unwrapApiResult(
    await apiClient.DELETE(
      "/functions/v1/catalog/curriculum_term_course/{id}",
      {
        params: { path: { id } },
      },
    ),
  );
}

export type CreateCatalogCourseInput = {
  departmentId: string;
  code: string;
  title: string;
  units: number;
  versionId: string;
  year: number;
  termSequence: number;
};

// A catalog course always fills a fixed slot; elective slots are added from
// "Add course / slot" with a label and no course.
export async function createCatalogCourse(input: CreateCatalogCourseInput) {
  const course = unwrapApiResult(
    await apiClient.POST("/functions/v1/catalog/course", {
      body: {
        department_id: input.departmentId,
        code: input.code,
        title: input.title,
        units: input.units,
        category: "major",
        is_elective: false,
        status: "active",
        repeatable_type: "none",
        initial_curriculum_slot: {
          curriculum_version_id: input.versionId,
          year_level: input.year,
          term_sequence: input.termSequence,
          slot_type: "required",
        },
      },
    }),
  );
  return course;
}

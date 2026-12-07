import { beforeEach, describe, expect, it, vi } from "vitest";
import { createCurriculumSlot, updateCurriculumSlot } from "./curricula-api";

const { postMock, patchMock } = vi.hoisted(() => ({
  postMock: vi.fn(),
  patchMock: vi.fn(),
}));

vi.mock("@/lib/api", () => ({
  apiClient: { POST: postMock, PATCH: patchMock },
  unwrapApiResult: (result: { data: unknown }) => result.data,
}));

const COURSE_ID = "11111111-1111-4111-8111-111111111111";

describe("Department Head curriculum slot requests", () => {
  beforeEach(() => {
    postMock.mockReset().mockResolvedValue({ data: { id: "slot" } });
    patchMock.mockReset().mockResolvedValue({ data: { id: "slot" } });
  });

  it("sends an elective slot with a trimmed label and no course", async () => {
    await createCurriculumSlot("term", {
      courseId: COURSE_ID,
      label: "  Major Elective 1  ",
      units: 3,
      type: "Elective slot",
    });
    expect(postMock).toHaveBeenCalledWith(
      "/functions/v1/catalog/curriculum_term_course",
      {
        body: {
          curriculum_term_id: "term",
          course_id: null,
          slot_label: "Major Elective 1",
          nominal_units: 3,
          slot_type: "elective",
          is_elective_slot: true,
        },
      },
    );
  });

  it("sends a fixed course with its course and no label", async () => {
    await createCurriculumSlot("term", {
      courseId: COURSE_ID,
      label: "leftover label",
      units: 3,
      type: "Required course",
    });
    expect(postMock).toHaveBeenCalledWith(
      "/functions/v1/catalog/curriculum_term_course",
      {
        body: {
          curriculum_term_id: "term",
          course_id: COURSE_ID,
          slot_label: null,
          nominal_units: 3,
          slot_type: "required",
          is_elective_slot: false,
        },
      },
    );
  });

  it("uses the same shape when editing a slot into an elective slot", async () => {
    await updateCurriculumSlot("slot", {
      courseId: COURSE_ID,
      label: "Major Elective 1",
      units: 2,
      type: "Elective slot",
    });
    expect(patchMock).toHaveBeenCalledWith(
      "/functions/v1/catalog/curriculum_term_course/{id}",
      {
        params: { path: { id: "slot" } },
        body: {
          course_id: null,
          slot_label: "Major Elective 1",
          nominal_units: 2,
          slot_type: "elective",
          is_elective_slot: true,
        },
      },
    );
  });
});

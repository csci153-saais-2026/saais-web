import { z } from "zod";
import type { ApiSchema } from "@/lib/api";

const units = z
  .number({ error: "Enter nominal requirement units." })
  .nonnegative("Enter zero or more units.")
  .multipleOf(0.25, "Use quarter-unit increments (for example, 3.25).");

export const curriculumSlotSchema = z
  .object({
    slot_type: z.enum(["required", "elective", "ge", "pe", "nstp"]),
    course_id: z.union([z.uuid("Select an active course."), z.literal("")]),
    slot_label: z.string().trim().max(150, "Use at most 150 characters."),
    nominal_units: units,
  })
  .strict()
  .superRefine((values, context) => {
    // Elective slots are placeholders: a label and no course (curriculum_slot_shape_valid).
    if (values.slot_type === "elective") {
      if (!values.slot_label) {
        context.addIssue({
          code: "custom",
          path: ["slot_label"],
          message: "Enter a label for the elective slot.",
        });
      }
      return;
    }
    if (!values.course_id) {
      context.addIssue({
        code: "custom",
        path: ["course_id"],
        message: "Select an active course.",
      });
    }
  });

export type CurriculumSlotValues = z.infer<typeof curriculumSlotSchema>;

function slotShape(parsed: CurriculumSlotValues) {
  const elective = parsed.slot_type === "elective";
  return {
    course_id: elective ? null : parsed.course_id,
    is_elective_slot: elective,
    slot_type: parsed.slot_type,
    slot_label: elective ? parsed.slot_label : null,
    nominal_units: parsed.nominal_units,
  };
}

export function curriculumSlotRequest(
  termId: string,
  values: CurriculumSlotValues,
): ApiSchema<"CurriculumTermCourseInsert"> {
  return {
    curriculum_term_id: termId,
    ...slotShape(curriculumSlotSchema.parse(values)),
  };
}

export function curriculumSlotUpdateRequest(
  values: CurriculumSlotValues,
): ApiSchema<"CurriculumTermCourseUpdate"> {
  return slotShape(curriculumSlotSchema.parse(values));
}

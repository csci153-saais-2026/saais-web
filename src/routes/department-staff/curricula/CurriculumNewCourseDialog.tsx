import { useRef, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { FormField } from "@/components/features/form-field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ApiClientError } from "@/lib/api";
import { useCreateCatalogCourse } from "@/hooks/use-create-catalog-course";
import { useCurriculum } from "@/hooks/use-curricula";
import { useCourseCatalogReferences } from "@/hooks/use-course-catalog";
import { useStaffScope } from "@/routes/department-staff/shared/use-staff-scope";
import { z } from "zod";
import type { CurriculumVersion } from "./curricula.api";
import { courseSchema } from "../course-catalog/course.schema";

const terms = [1, 2, 3, 4, 5].flatMap((year) =>
  [1, 2, 3].map((term) => ({
    value: `${year}:${term}`,
    label: `Year ${year} · ${["Semester 1", "Semester 2", "Midyear"][term - 1]}`,
    year,
    term,
  })),
);

const newCourseSchema = courseSchema.extend({
  department_id: z.uuid("Choose a department.").optional(),
  term_position: courseSchema.shape.code,
});
type Values = import("zod").infer<typeof newCourseSchema>;

function message(error: unknown) {
  if (error instanceof ApiClientError && error.isNetworkError)
    return "The save result could not be confirmed. Refresh the curriculum before retrying.";
  return error instanceof Error
    ? error.message
    : "The course could not be added.";
}

export function CurriculumNewCourseDialog({
  selectedVersion,
  onClose,
  onCreated,
}: {
  selectedVersion: CurriculumVersion;
  onClose: () => void;
  onCreated: (versionId: string) => void;
}) {
  const [saveError, setSaveError] = useState("");
  const submitting = useRef(false);
  const catalogCourse = useCreateCatalogCourse();
  const scope = useStaffScope();
  const departments = useCourseCatalogReferences();
  const authorizedDepartmentId =
    scope.status === "ready" ? scope.departmentId : "";
  const {
    register,
    control,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<Values>({
    resolver: zodResolver(newCourseSchema),
    defaultValues: {
      code: "",
      title: "",
      units: 3,
      type: "non_elective",
      category: "major",
      status: "active",
      term_position: "1:1",
    },
  });
  const versionId = selectedVersion.id;
  const detail = useCurriculum(versionId);
  const pending = isSubmitting || catalogCourse.isPending;

  async function submit(values: Values) {
    if (submitting.current) return;
    submitting.current = true;
    setSaveError("");
    try {
      const { term_position, ...courseFields } = values;
      const department_id =
        courseFields.department_id || authorizedDepartmentId;
      delete courseFields.department_id;
      const parsed = courseSchema.parse(courseFields);
      const position =
        terms.find((term) => term.value === term_position) ?? terms[0];
      const selectedDepartment = (departments.data?.departments ?? []).find(
        (department) => department.id === department_id,
      );
      if (
        !selectedDepartment ||
        selectedDepartment.id !== authorizedDepartmentId
      ) {
        throw new Error(
          "You can create courses only in your assigned department.",
        );
      }
      await catalogCourse.mutateAsync({
        ...parsed,
        initial_curriculum_slot: {
          curriculum_version_id: versionId,
          year_level: position.year,
          term_sequence: position.term,
          slot_type: "required",
        },
      });
      onCreated(versionId);
    } catch (error) {
      setSaveError(message(error));
    } finally {
      submitting.current = false;
    }
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !pending) onClose();
      }}
    >
      <DialogContent
        className="max-h-[90dvh] max-w-[640px] overflow-y-auto"
        showCloseButton={!pending}
      >
        <DialogHeader>
          <DialogTitle>New course</DialogTitle>
          <DialogDescription className="sr-only">
            Create a catalog course and add it to a curriculum term.
          </DialogDescription>
        </DialogHeader>
        <form
          noValidate
          className="grid gap-4"
          aria-busy={pending}
          onSubmit={(event) => {
            void handleSubmit(submit)(event);
          }}
        >
          <fieldset
            disabled={pending}
            className="grid min-w-0 gap-4 sm:grid-cols-2"
          >
            <FormField
              label="Course code"
              htmlFor="new-curriculum-course-code"
              error={errors.code?.message}
            >
              <Input id="new-curriculum-course-code" {...register("code")} />
            </FormField>
            <FormField
              label="Course title"
              htmlFor="new-curriculum-course-title"
              error={errors.title?.message}
            >
              <Input id="new-curriculum-course-title" {...register("title")} />
            </FormField>
            <FormField
              label="Units"
              htmlFor="new-curriculum-course-units"
              error={errors.units?.message}
            >
              <Input
                id="new-curriculum-course-units"
                type="number"
                min="0.25"
                step="0.25"
                {...register("units", { valueAsNumber: true })}
              />
            </FormField>
            <FormField
              label="Department"
              htmlFor="new-curriculum-course-department"
            >
              <Controller
                name="department_id"
                control={control}
                render={({ field }) => (
                  <Select
                    value={field.value || authorizedDepartmentId}
                    onValueChange={field.onChange}
                    disabled={
                      pending || departments.isError || departments.isPending
                    }
                  >
                    <SelectTrigger
                      id="new-curriculum-course-department"
                      className="w-full"
                    >
                      <SelectValue placeholder="Select a department" />
                    </SelectTrigger>
                    <SelectContent>
                      {(departments.data?.departments ?? []).map(
                        (department) => (
                          <SelectItem key={department.id} value={department.id}>
                            <span
                              className="block max-w-full truncate"
                              title={department.name}
                            >
                              {department.name}
                            </span>
                          </SelectItem>
                        ),
                      )}
                    </SelectContent>
                  </Select>
                )}
              />
            </FormField>
            <FormField label="Term" htmlFor="new-curriculum-course-term">
              <Controller
                name="term_position"
                control={control}
                render={({ field }) => (
                  <Select
                    value={field.value}
                    onValueChange={field.onChange}
                    disabled={pending}
                  >
                    <SelectTrigger
                      id="new-curriculum-course-term"
                      className="w-full"
                    >
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {terms.map((term) => (
                        <SelectItem key={term.value} value={term.value}>
                          {term.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </FormField>
          </fieldset>
          {(saveError || detail.isError || departments.isError) && (
            <p role="alert" className="text-sm text-destructive">
              {saveError ||
                (detail.isError
                  ? message(detail.error)
                  : message(departments.error))}
            </p>
          )}
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={pending}
              onClick={onClose}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={
                pending ||
                detail.isPending ||
                departments.isPending ||
                departments.isError
              }
            >
              {pending ? "Adding course..." : "Add course"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

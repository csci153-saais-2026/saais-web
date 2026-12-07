import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ApiSchema } from "@/lib/api";
import { AdminAccountEditDialog } from "./AdminAccountEditDialog";

afterEach(cleanup);

describe("admin account role scopes", () => {
  it("blocks changing an ambiguous scope when the same primary role has multiple assignments", async () => {
    HTMLElement.prototype.scrollIntoView = vi.fn();
    const account = {
      profile: {
        id: "user",
        full_name: "Person",
        role: "adviser",
        status: "active",
        faculty_id: "faculty-a",
        department_id: "department-a",
      },
      role_assignments: [
        {
          role: "adviser",
          faculty_id: "faculty-a",
          department_id: "department-a",
        },
        {
          role: "adviser",
          faculty_id: "faculty-b",
          department_id: "department-b",
        },
      ],
    } as unknown as ApiSchema<"AccountSummary">;
    const submit = vi.fn().mockResolvedValue(undefined);
    render(
      <AdminAccountEditDialog
        account={account}
        faculties={[
          { id: "faculty-a", name: "A" },
          { id: "faculty-b", name: "B" },
        ]}
        departments={[
          { id: "department-a", name: "A", faculty_id: "faculty-a" },
          { id: "department-b", name: "B", faculty_id: "faculty-b" },
        ]}
        submitting={false}
        submissionError={null}
        onOpenChange={() => {}}
        onSubmit={submit}
      />,
    );
    fireEvent.click(screen.getByRole("combobox", { name: "Faculty" }));
    fireEvent.click(await screen.findByRole("option", { name: "B" }));
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
    expect(screen.getByRole("alert").textContent).toContain(
      "multiple assignments",
    );
    expect(submit).not.toHaveBeenCalled();
  });
  it("adds a dean grant without a department beside departmental roles", () => {
    const account = {
      profile: {
        id: "user",
        full_name: "Person",
        role: "admin",
        status: "active",
        faculty_id: "faculty-a",
        department_id: "department-a",
      },
      role_assignments: [
        { role: "admin", faculty_id: null, department_id: null },
        {
          role: "department_head",
          faculty_id: "faculty-a",
          department_id: "department-a",
        },
      ],
    } as unknown as ApiSchema<"AccountSummary">;
    const submit = vi.fn().mockResolvedValue(undefined);
    render(
      <AdminAccountEditDialog
        account={account}
        faculties={[{ id: "faculty-a", name: "A" }]}
        departments={[
          { id: "department-a", name: "A", faculty_id: "faculty-a" },
        ]}
        submitting={false}
        submissionError={null}
        onOpenChange={() => {}}
        onSubmit={submit}
      />,
    );
    fireEvent.click(screen.getByRole("checkbox", { name: "Dean" }));
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
    expect(submit.mock.calls[0][0].role_assignments).toContainEqual({
      role: "dean",
      faculty_id: "faculty-a",
      department_id: null,
    });
  });
  it("preserves distinct existing scopes when saving an unrelated edit", () => {
    const roles = [
      { role: "admin", faculty_id: null, department_id: null },
      { role: "dean", faculty_id: "faculty-a", department_id: null },
      {
        role: "department_head",
        faculty_id: "faculty-b",
        department_id: "department-b",
      },
      {
        role: "adviser",
        faculty_id: "faculty-a",
        department_id: "department-a",
      },
      {
        role: "adviser",
        faculty_id: "faculty-b",
        department_id: "department-b",
      },
    ];
    const account = {
      profile: {
        id: "user",
        full_name: "Person",
        role: "admin",
        status: "active",
        faculty_id: "faculty-a",
        department_id: "department-a",
      },
      role_assignments: roles,
    } as unknown as ApiSchema<"AccountSummary">;
    const submit = vi.fn().mockResolvedValue(undefined);
    render(
      <AdminAccountEditDialog
        account={account}
        faculties={[
          { id: "faculty-a", name: "A" },
          { id: "faculty-b", name: "B" },
        ]}
        departments={[
          { id: "department-a", name: "A", faculty_id: "faculty-a" },
          { id: "department-b", name: "B", faculty_id: "faculty-b" },
        ]}
        submitting={false}
        submissionError={null}
        onOpenChange={() => {}}
        onSubmit={submit}
      />,
    );
    fireEvent.change(screen.getByLabelText("Full name"), {
      target: { value: "Updated Person" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
    expect(submit).toHaveBeenCalledOnce();
    expect(submit.mock.calls[0][0].role_assignments).toEqual(roles);
  });
});

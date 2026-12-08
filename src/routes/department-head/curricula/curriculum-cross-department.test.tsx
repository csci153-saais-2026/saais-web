import { describe, expect, it } from "vitest";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { getResponse, http, HttpResponse } from "msw";
import { saaisMswHandlers } from "@/mocks/handlers";
import { saaisMockServer } from "@/mocks/node";
import { MOCK_IDS } from "@/mocks/personas";
import CurriculaPage from "./CurriculaPage";
import {
  renderDepartmentHead,
  setupDepartmentHeadMockApi,
} from "../test-utils";

setupDepartmentHeadMockApi();

// A course owned by another department, added to this test's API response only.
const mathCourse = {
  id: "33333333-3333-4333-8333-333333333333",
  department_id: MOCK_IDS.deptDabe,
  code: "MATH 11",
  title: "Calculus",
  units: 3,
  status: "active",
  repeatable_type: "none",
};

describe("Curriculum courses from other departments", () => {
  it("lets a Department Head add an active course owned by another department", async () => {
    const created: Record<string, unknown>[] = [];
    saaisMockServer.use(
      http.get("*/rest/v1/course", async ({ request }) => {
        const original = await getResponse(saaisMswHandlers, request);
        const rows = (await original!.json()) as unknown[];
        const firstPage =
          new URL(request.url).searchParams.get("offset") === "0";
        return HttpResponse.json(firstPage ? [...rows, mathCourse] : rows);
      }),
      http.post(
        "*/functions/v1/catalog/curriculum_term_course",
        async ({ request }) => {
          const body = (await request.json()) as Record<string, unknown>;
          created.push(body);
          return HttpResponse.json(
            { ...body, id: "44444444-4444-4444-8444-444444444444" },
            { status: 201 },
          );
        },
      ),
    );
    renderDepartmentHead(<CurriculaPage />);
    await screen.findByText("Year 1 · Semester 1");

    fireEvent.click(
      screen.getAllByRole("button", { name: "Add course / slot" })[0],
    );
    const slotForm = within(
      screen.getByRole("dialog", { name: "Add course / slot" }),
    );
    fireEvent.keyDown(
      slotForm.getByRole("combobox", { name: "Active course" }),
      { key: "ArrowDown" },
    );
    fireEvent.click(
      await screen.findByRole("option", { name: "MATH 11 — Calculus" }),
    );
    fireEvent.click(slotForm.getByRole("button", { name: "Add" }));

    expect(await screen.findByText("MATH 11 was saved.")).toBeTruthy();
    await waitFor(() => expect(created).toHaveLength(1));
    expect(created[0]).toMatchObject({
      course_id: mathCourse.id,
      is_elective_slot: false,
      slot_type: "required",
    });
  });
});

import { waitForLoaded } from "@/test/wait-for-loaded";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import AdminAccountsPage from "./AdminAccountsPage";

const { getMock, postMock, patchMock, retryHydrationMock } = vi.hoisted(() => ({
  getMock: vi.fn(),
  postMock: vi.fn(),
  patchMock: vi.fn(),
  retryHydrationMock: vi.fn(),
}));

vi.mock("@/lib/api", () => ({
  apiClient: { GET: getMock, POST: postMock, PATCH: patchMock },
  unwrapApiResult: (result: { data: unknown }) => result.data,
}));

vi.mock("@/hooks/use-auth", () => ({
  useAuth: () => ({
    user: { email: "admin@vsu.edu.ph" },
    retryHydration: retryHydrationMock,
  }),
}));

const account = {
  profile: {
    id: "profile-1",
    role: "adviser",
    roles: ["adviser", "department_head"],
    email: "alex@vsu.edu.ph",
    full_name: "Alex Adviser",
    student_number: null,
    status: "active",
    invitation_status: "accepted",
    faculty_id: "faculty-1",
    department_id: "department-1",
    created_at: "2026-01-01T00:00:00Z",
    updated_at: "2026-01-01T00:00:00Z",
  },
  role_assignments: [
    {
      id: "role-1",
      profile_id: "profile-1",
      role: "adviser",
      faculty_id: "faculty-1",
      department_id: "department-1",
      created_at: "2026-01-01T00:00:00Z",
    },
    {
      id: "role-2",
      profile_id: "profile-1",
      role: "department_head",
      faculty_id: "faculty-1",
      department_id: "department-1",
      created_at: "2026-01-01T00:00:00Z",
    },
  ],
  student_organization: null,
} as const;
const faculties = [
  { id: "faculty-1", name: "Faculty of Computing" },
  { id: "faculty-2", name: "Faculty of Agriculture" },
];
const departments = [
  {
    id: "department-1",
    name: "Computer Science",
    faculty_id: "faculty-1",
  },
  {
    id: "department-2",
    name: "Agriculture",
    faculty_id: "faculty-2",
  },
];
const programs = [
  {
    id: "program-1",
    code: "CS",
    name: "Computer Science",
    department_id: "department-1",
    status: "active",
  },
];
const curricula = [
  {
    id: "curriculum-1",
    program_id: "program-1",
    version_label: "CS 2026",
    status: "active",
  },
];

function clickAccountAction(accountName: string, action: string) {
  const trigger = screen.getByRole("button", {
    name: `Actions for ${accountName}`,
  });
  trigger.focus();
  fireEvent.keyDown(trigger, { key: "Enter", code: "Enter" });
  fireEvent.click(screen.getByRole("menuitem", { name: action }));
}

function renderPage() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <AdminAccountsPage />
    </QueryClientProvider>,
  );
}

describe("AdminAccountsPage", () => {
  beforeEach(() => {
    getMock.mockReset();
    postMock.mockReset();
    patchMock.mockReset();
    retryHydrationMock.mockReset();
    postMock.mockImplementation((path: string) =>
      Promise.resolve({
        data: path.endsWith("resend-invite")
          ? {
              success: true,
              message: "Invitation resent.",
              profile_id: "profile-1",
              invitation_status: "pending",
              invitation_sent_at: "2026-01-02T00:00:00Z",
              invitation_expires_at: "2026-01-09T00:00:00Z",
            }
          : path.endsWith("revoke-invite")
            ? account.profile
            : {
                success: true,
                message: "Invitation dispatched.",
                profile_id: "profile-new",
              },
        response: new Response(),
      }),
    );
    patchMock.mockResolvedValue({
      data: account.profile,
      response: new Response(),
    });
    HTMLElement.prototype.scrollIntoView = vi.fn();
    getMock.mockImplementation((path: string) =>
      Promise.resolve({
        data:
          path === "/functions/v1/accounts"
            ? [account]
            : path === "/rest/v1/faculty"
              ? faculties
              : path === "/rest/v1/department"
                ? departments
                : path === "/rest/v1/program"
                  ? programs
                  : path === "/rest/v1/curriculum_version"
                    ? curricula
                    : [],
        response: new Response(),
      }),
    );
  });

  afterEach(cleanup);

  it("loads a bounded account page with roles, organization, and lifecycle states", async () => {
    renderPage();

    expect(await screen.findByText("Alex Adviser")).toBeTruthy();
    await waitForLoaded();
    expect(screen.getByText("alex@vsu.edu.ph")).toBeTruthy();
    expect(screen.getByText("Faculty of Computing")).toBeTruthy();
    expect(screen.getByText("Computer Science")).toBeTruthy();
    expect(screen.getByText("Adviser")).toBeTruthy();
    expect(screen.getByText("Department Head")).toBeTruthy();
    expect(screen.getByText("Invitation: Accepted")).toBeTruthy();
    expect(
      screen.getByRole("button", { name: "Actions for Alex Adviser" }),
    ).toBeTruthy();
    expect(getMock).toHaveBeenCalledWith(
      "/functions/v1/accounts",
      expect.objectContaining({
        params: {
          query: { limit: 21, offset: 0 },
        },
      }),
    );
  });

  it("sends search and role filters to the list operation", async () => {
    renderPage();
    await screen.findByText("Alex Adviser");

    fireEvent.change(
      screen.getByRole("searchbox", { name: "Search accounts" }),
      {
        target: { value: "alex" },
      },
    );
    await waitFor(() => {
      expect(getMock).toHaveBeenLastCalledWith(
        "/functions/v1/accounts",
        expect.objectContaining({
          params: {
            query: { limit: 21, offset: 0, search: "alex" },
          },
        }),
      );
    });

    fireEvent.click(screen.getByRole("combobox", { name: "Role" }));
    fireEvent.click(await screen.findByRole("option", { name: "Adviser" }));
    await waitFor(() => {
      expect(getMock).toHaveBeenLastCalledWith(
        "/functions/v1/accounts",
        expect.objectContaining({
          params: {
            query: { limit: 21, offset: 0, search: "alex", role: "adviser" },
          },
        }),
      );
    });
  });

  it("shows explicit empty and request error states", async () => {
    getMock.mockImplementation((path: string) =>
      path === "/functions/v1/accounts"
        ? Promise.resolve({ data: [], response: new Response() })
        : Promise.resolve({ data: [], response: new Response() }),
    );
    const { unmount } = renderPage();
    expect(
      await screen.findByText(
        "No accounts match these search and filter values.",
      ),
    ).toBeTruthy();

    unmount();
    getMock.mockImplementation((path: string) =>
      path === "/functions/v1/accounts"
        ? Promise.reject(new Error("Accounts unavailable"))
        : Promise.resolve({ data: [], response: new Response() }),
    );
    renderPage();
    const errors = await screen.findAllByRole("alert");
    expect(
      errors.some((error) =>
        error.textContent?.includes("Accounts unavailable"),
      ),
    ).toBe(true);
  });

  it("requests the next bounded page only when another row exists", async () => {
    const pageRows = Array.from({ length: 21 }, (_, index) => ({
      ...account,
      profile: { ...account.profile, id: `profile-${index}` },
      role_assignments: account.role_assignments.map((assignment) => ({
        ...assignment,
        profile_id: `profile-${index}`,
      })),
    }));
    getMock.mockImplementation(
      (path: string, options?: { params?: { query?: { offset?: number } } }) =>
        Promise.resolve({
          data:
            path === "/functions/v1/accounts"
              ? options?.params?.query?.offset === 20
                ? [pageRows[20]]
                : pageRows
              : path === "/rest/v1/faculty"
                ? faculties
                : departments,
          response: new Response(),
        }),
    );

    renderPage();
    await screen.findAllByText("Alex Adviser");
    fireEvent.click(screen.getByRole("button", { name: "Next" }));

    await waitFor(() => {
      expect(getMock).toHaveBeenLastCalledWith(
        "/functions/v1/accounts",
        expect.objectContaining({
          params: { query: { limit: 21, offset: 20 } },
        }),
      );
    });
  });

  it("submits a valid account invitation and reports success", async () => {
    renderPage();
    fireEvent.click(screen.getByRole("button", { name: "Add account" }));

    fireEvent.change(await screen.findByLabelText("Full name"), {
      target: { value: "New Administrator" },
    });
    fireEvent.change(screen.getByLabelText("VSU email"), {
      target: { value: "new.admin@vsu.edu.ph" },
    });
    fireEvent.click(screen.getByRole("checkbox", { name: "System Admin" }));
    fireEvent.click(screen.getByRole("button", { name: "Send invitation" }));

    await waitFor(() => {
      expect(postMock).toHaveBeenCalledWith(
        "/functions/v1/auth/invite",
        expect.objectContaining({
          body: {
            email: "new.admin@vsu.edu.ph",
            full_name: "New Administrator",
            role: "admin",
          },
        }),
      );
    });
    expect(await screen.findByText("Invitation dispatched.")).toBeTruthy();
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("resets selected roles when the invitation dialog closes and reopens", async () => {
    renderPage();
    fireEvent.click(screen.getByRole("button", { name: "Add account" }));
    const systemAdmin = await screen.findByRole("checkbox", {
      name: "System Admin",
    });
    await waitFor(() =>
      expect(systemAdmin.hasAttribute("disabled")).toBe(false),
    );
    fireEvent.click(systemAdmin);
    await waitFor(() =>
      expect(systemAdmin.getAttribute("aria-checked")).toBe("true"),
    );

    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Add account" }));

    expect(
      (
        await screen.findByRole("checkbox", { name: "System Admin" })
      ).getAttribute("aria-checked"),
    ).toBe("false");
  });

  it("validates identity fields before sending an invitation", async () => {
    renderPage();
    // Let the account list and catalogs settle before opening the dialog.
    await screen.findByText("Alex Adviser");
    await waitForLoaded();
    fireEvent.click(screen.getByRole("button", { name: "Add account" }));
    fireEvent.click(
      await screen.findByRole("checkbox", { name: "System Admin" }),
    );
    fireEvent.change(screen.getByLabelText("Full name"), {
      target: { value: "New Administrator" },
    });
    fireEvent.change(screen.getByLabelText("VSU email"), {
      target: { value: "new.admin@example.com" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Send invitation" }));

    expect(
      await screen.findByText(
        "Use an institutional email ending in @vsu.edu.ph.",
        undefined,
        { timeout: 12000 },
      ),
    ).toBeTruthy();
    expect(postMock).not.toHaveBeenCalled();
  });

  it("filters student catalogs and resets dependent selections", async () => {
    const agricultureAdviser = {
      ...account,
      profile: {
        ...account.profile,
        id: "profile-2",
        full_name: "Ag Adviser",
        email: "ag.adviser@vsu.edu.ph",
        faculty_id: "faculty-2",
        department_id: "department-2",
      },
      role_assignments: [
        {
          ...account.role_assignments[0],
          id: "role-3",
          profile_id: "profile-2",
          faculty_id: "faculty-2",
          department_id: "department-2",
        },
      ],
    };
    getMock.mockImplementation((path: string) =>
      Promise.resolve({
        data:
          path === "/functions/v1/accounts"
            ? [account, agricultureAdviser]
            : path === "/rest/v1/faculty"
              ? faculties
              : path === "/rest/v1/department"
                ? departments
                : path === "/rest/v1/program"
                  ? [
                      ...programs,
                      {
                        id: "program-2",
                        code: "AG",
                        name: "Agriculture",
                        department_id: "department-2",
                        status: "active",
                      },
                      {
                        id: "program-inactive",
                        code: "OLD",
                        name: "Inactive program",
                        department_id: "department-1",
                        status: "inactive",
                      },
                    ]
                  : path === "/rest/v1/curriculum_version"
                    ? [
                        ...curricula,
                        {
                          id: "curriculum-inactive",
                          program_id: "program-1",
                          version_label: "CS 2024",
                          status: "inactive",
                        },
                      ]
                    : [],
        response: new Response(),
      }),
    );
    renderPage();
    fireEvent.click(screen.getByRole("button", { name: "Add account" }));
    const studentRole = await screen.findByRole("checkbox", {
      name: "Student",
    });
    await waitFor(() =>
      expect(studentRole.hasAttribute("disabled")).toBe(false),
    );
    fireEvent.click(studentRole);
    await waitFor(() =>
      expect(
        screen
          .getByRole("combobox", { name: "Faculty" })
          .hasAttribute("disabled"),
      ).toBe(false),
    );
    fireEvent.click(screen.getByRole("combobox", { name: "Faculty" }));
    fireEvent.click(
      await screen.findByRole("option", { name: "Faculty of Computing" }),
    );
    fireEvent.click(screen.getByRole("combobox", { name: "Department" }));
    fireEvent.click(
      await screen.findByRole("option", { name: "Computer Science" }),
    );

    fireEvent.click(screen.getByRole("combobox", { name: "Program" }));
    expect(
      await screen.findByRole("option", { name: "CS · Computer Science" }),
    ).toBeTruthy();
    expect(
      screen.queryByRole("option", { name: "Inactive program" }),
    ).toBeNull();
    fireEvent.click(
      screen.getByRole("option", { name: "CS · Computer Science" }),
    );
    fireEvent.click(screen.getByRole("combobox", { name: "Curriculum" }));
    expect(await screen.findByRole("option", { name: "CS 2026" })).toBeTruthy();
    expect(screen.queryByRole("option", { name: "CS 2024" })).toBeNull();
    fireEvent.click(screen.getByRole("option", { name: "CS 2026" }));
    fireEvent.click(screen.getByRole("combobox", { name: "Initial adviser" }));
    expect(
      await screen.findByRole("option", { name: "Alex Adviser" }),
    ).toBeTruthy();
    expect(screen.queryByRole("option", { name: "Ag Adviser" })).toBeNull();
    fireEvent.click(screen.getByRole("option", { name: "Alex Adviser" }));

    fireEvent.click(screen.getByRole("combobox", { name: "Faculty" }));
    fireEvent.click(
      await screen.findByRole("option", { name: "Faculty of Agriculture" }),
    );
    expect(
      screen
        .getByRole("combobox", { name: "Program" })
        .hasAttribute("disabled"),
    ).toBe(true);
    expect(
      screen
        .getByRole("combobox", { name: "Curriculum" })
        .hasAttribute("disabled"),
    ).toBe(true);
    expect(
      screen
        .getByRole("combobox", { name: "Initial adviser" })
        .hasAttribute("disabled"),
    ).toBe(true);
  });

  it("uses the first checked role as primary and sends remaining role assignments", async () => {
    renderPage();
    fireEvent.click(screen.getByRole("button", { name: "Add account" }));

    fireEvent.change(await screen.findByLabelText("Full name"), {
      target: { value: "New Department Lead" },
    });
    fireEvent.change(screen.getByLabelText("VSU email"), {
      target: { value: "new.lead@vsu.edu.ph" },
    });
    fireEvent.click(screen.getByRole("checkbox", { name: "System Admin" }));
    fireEvent.click(screen.getByRole("checkbox", { name: "Department Head" }));

    fireEvent.click(screen.getByRole("combobox", { name: "Faculty" }));
    fireEvent.click(
      await screen.findByRole("option", { name: "Faculty of Computing" }),
    );
    fireEvent.click(screen.getByRole("combobox", { name: "Department" }));
    fireEvent.click(
      await screen.findByRole("option", { name: "Computer Science" }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Send invitation" }));

    await waitFor(() => {
      expect(postMock).toHaveBeenCalledWith(
        "/functions/v1/auth/invite",
        expect.objectContaining({
          body: {
            email: "new.lead@vsu.edu.ph",
            full_name: "New Department Lead",
            role: "admin",
            role_assignments: [
              {
                role: "department_head",
                faculty_id: "faculty-1",
                department_id: "department-1",
              },
            ],
          },
        }),
      );
    });
  });

  it("makes Student exclusive and includes required student provisioning fields", async () => {
    renderPage();
    fireEvent.click(screen.getByRole("button", { name: "Add account" }));

    fireEvent.change(await screen.findByLabelText("Full name"), {
      target: { value: "New Student" },
    });
    fireEvent.change(screen.getByLabelText("VSU email"), {
      target: { value: "new.student@vsu.edu.ph" },
    });
    fireEvent.click(screen.getByRole("checkbox", { name: "System Admin" }));
    fireEvent.click(screen.getByRole("checkbox", { name: "Department Head" }));
    fireEvent.click(screen.getByRole("checkbox", { name: "Student" }));

    const adminRole = screen.getByRole("checkbox", { name: "System Admin" });
    const departmentHeadRole = screen.getByRole("checkbox", {
      name: "Department Head",
    });
    expect(adminRole.getAttribute("aria-checked")).toBe("false");
    expect(adminRole.hasAttribute("disabled")).toBe(true);
    expect(departmentHeadRole.getAttribute("aria-checked")).toBe("false");
    expect(departmentHeadRole.hasAttribute("disabled")).toBe(true);

    fireEvent.click(screen.getByRole("combobox", { name: "Faculty" }));
    fireEvent.click(
      await screen.findByRole("option", { name: "Faculty of Computing" }),
    );
    fireEvent.click(screen.getByRole("combobox", { name: "Department" }));
    fireEvent.click(
      await screen.findByRole("option", { name: "Computer Science" }),
    );
    fireEvent.change(screen.getByLabelText("Student number"), {
      target: { value: "26-1-00001" },
    });
    fireEvent.change(screen.getByLabelText("Entry year (optional)"), {
      target: { value: "2026" },
    });
    fireEvent.click(screen.getByRole("combobox", { name: "Program" }));
    fireEvent.click(
      await screen.findByRole("option", { name: "CS · Computer Science" }),
    );
    fireEvent.click(screen.getByRole("combobox", { name: "Curriculum" }));
    fireEvent.click(await screen.findByRole("option", { name: "CS 2026" }));
    fireEvent.click(screen.getByRole("combobox", { name: "Initial adviser" }));
    fireEvent.click(
      await screen.findByRole("option", { name: "Alex Adviser" }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Send invitation" }));

    await waitFor(() => {
      expect(postMock).toHaveBeenCalledWith(
        "/functions/v1/auth/invite",
        expect.objectContaining({
          body: {
            email: "new.student@vsu.edu.ph",
            full_name: "New Student",
            role: "student",
            student_number: "26-1-00001",
            program_id: "program-1",
            curriculum_version_id: "curriculum-1",
            adviser_id: "profile-1",
            entry_year: 2026,
          },
        }),
      );
    });
  });

  it("keeps the provisioning dialog open and reports API failures", async () => {
    postMock.mockRejectedValueOnce(new Error("Duplicate email conflict"));
    renderPage();
    fireEvent.click(screen.getByRole("button", { name: "Add account" }));

    fireEvent.change(await screen.findByLabelText("Full name"), {
      target: { value: "Existing Administrator" },
    });
    fireEvent.change(screen.getByLabelText("VSU email"), {
      target: { value: "existing.admin@vsu.edu.ph" },
    });
    fireEvent.click(screen.getByRole("checkbox", { name: "System Admin" }));
    fireEvent.click(screen.getByRole("button", { name: "Send invitation" }));

    expect((await screen.findByRole("alert")).textContent).toContain(
      "Duplicate email conflict",
    );
    expect(screen.getByRole("dialog")).toBeTruthy();
  });

  it("keeps an invitation dialog open while submission is pending", async () => {
    let resolveInvite:
      ((value: { data: unknown; response: Response }) => void) | undefined;
    postMock.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveInvite = resolve;
        }),
    );
    renderPage();
    fireEvent.click(screen.getByRole("button", { name: "Add account" }));
    fireEvent.change(await screen.findByLabelText("Full name"), {
      target: { value: "New Administrator" },
    });
    fireEvent.change(screen.getByLabelText("VSU email"), {
      target: { value: "new.admin@vsu.edu.ph" },
    });
    fireEvent.click(screen.getByRole("checkbox", { name: "System Admin" }));
    fireEvent.click(screen.getByRole("button", { name: "Send invitation" }));
    await waitFor(() => expect(postMock).toHaveBeenCalledTimes(1));

    fireEvent.keyDown(document, { key: "Escape", code: "Escape" });
    expect(screen.getByRole("dialog")).toBeTruthy();
    expect(
      screen
        .getByRole("button", { name: "Add account", hidden: true })
        .hasAttribute("disabled"),
    ).toBe(true);

    resolveInvite?.({
      data: { success: true, message: "Invitation dispatched." },
      response: new Response(),
    });
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("shows an optional department selector for adviser assignments", async () => {
    const adviserOnlyAccount = {
      ...account,
      profile: {
        ...account.profile,
        roles: ["adviser"],
        department_id: null,
      },
      role_assignments: [
        {
          ...account.role_assignments[0],
          department_id: null,
        },
      ],
    };
    getMock.mockImplementation((path: string) =>
      Promise.resolve({
        data:
          path === "/functions/v1/accounts"
            ? [adviserOnlyAccount]
            : path === "/rest/v1/faculty"
              ? faculties
              : departments,
        response: new Response(),
      }),
    );

    renderPage();
    await screen.findByText("Alex Adviser");
    clickAccountAction("Alex Adviser", "Edit");

    expect(screen.getByRole("combobox", { name: "Department" })).toBeTruthy();
  });

  describe("System Admin role management", () => {
    // An admin account; set `email` to the signed-in user's to make it their own.
    const adminAccount = (email: string) => ({
      ...account,
      profile: {
        ...account.profile,
        id: "admin-1",
        role: "admin",
        roles: ["admin"],
        email,
        full_name: "Ada Admin",
        faculty_id: null,
        department_id: null,
      },
      role_assignments: [
        {
          id: "role-admin",
          profile_id: "admin-1",
          role: "admin",
          faculty_id: null,
          department_id: null,
          created_at: "2026-01-01T00:00:00Z",
        },
      ],
    });

    function listAccounts(accounts: unknown[]) {
      getMock.mockImplementation((path: string) =>
        Promise.resolve({
          data:
            path === "/functions/v1/accounts"
              ? accounts
              : path === "/rest/v1/faculty"
                ? faculties
                : path === "/rest/v1/department"
                  ? departments
                  : [],
          response: new Response(),
        }),
      );
    }

    async function chooseOption(label: string, option: string) {
      fireEvent.click(screen.getByRole("combobox", { name: label }));
      fireEvent.click(await screen.findByRole("option", { name: option }));
    }

    it("lets an admin edit their own roles but not their own status", async () => {
      listAccounts([adminAccount("admin@vsu.edu.ph")]);
      renderPage();
      await screen.findByText("Ada Admin");
      clickAccountAction("Ada Admin", "Edit");

      expect(await screen.findByRole("dialog")).toBeTruthy();
      expect(
        screen
          .getByRole("combobox", { name: "Account status" })
          .hasAttribute("disabled"),
      ).toBe(true);
      fireEvent.click(screen.getByRole("checkbox", { name: "Adviser" }));
      await chooseOption("Faculty", "Faculty of Computing");
      fireEvent.click(screen.getByRole("button", { name: "Save changes" }));

      await waitFor(() => expect(patchMock).toHaveBeenCalledOnce());
      expect(patchMock.mock.calls[0][1].body.role_assignments).toEqual([
        { role: "admin", faculty_id: null, department_id: null },
        { role: "adviser", faculty_id: "faculty-1", department_id: null },
      ]);
      await waitFor(() => expect(retryHydrationMock).toHaveBeenCalledOnce());
    });

    it("warns and requires confirmation before an admin removes their own System Admin role", async () => {
      listAccounts([adminAccount("admin@vsu.edu.ph")]);
      renderPage();
      await screen.findByText("Ada Admin");
      clickAccountAction("Ada Admin", "Edit");
      await screen.findByRole("dialog");

      await chooseOption("Primary role", "Adviser");
      await chooseOption("Faculty", "Faculty of Computing");
      await chooseOption("Department", "Computer Science");

      expect(
        screen.getByText("You are removing your own System Admin role."),
      ).toBeTruthy();
      const save = screen.getByRole("button", {
        name: "Remove my admin access and save",
      });
      expect(save.hasAttribute("disabled")).toBe(true);
      fireEvent.click(
        screen.getByRole("checkbox", {
          name: "I understand I will lose System Admin access.",
        }),
      );
      expect(save.hasAttribute("disabled")).toBe(false);
      fireEvent.click(save);

      await waitFor(() => expect(patchMock).toHaveBeenCalledOnce());
      expect(patchMock).toHaveBeenCalledWith(
        "/functions/v1/accounts/{profile_id}",
        expect.objectContaining({
          body: expect.objectContaining({
            role: "adviser",
            role_assignments: [
              {
                role: "adviser",
                faculty_id: "faculty-1",
                department_id: "department-1",
              },
            ],
          }),
        }),
      );
      // Reloading the signed-in user's roles moves them out of the admin area.
      await waitFor(() => expect(retryHydrationMock).toHaveBeenCalledOnce());
    });

    it("shows the server's error when the last active admin tries to remove their admin role", async () => {
      listAccounts([adminAccount("admin@vsu.edu.ph")]);
      patchMock.mockRejectedValue(
        new Error(
          "At least one active System Admin must remain. Assign the role to another account first.",
        ),
      );
      renderPage();
      await screen.findByText("Ada Admin");
      clickAccountAction("Ada Admin", "Edit");
      await screen.findByRole("dialog");
      await chooseOption("Primary role", "Adviser");
      await chooseOption("Faculty", "Faculty of Computing");
      fireEvent.click(
        screen.getByRole("checkbox", {
          name: "I understand I will lose System Admin access.",
        }),
      );
      fireEvent.click(
        screen.getByRole("button", { name: "Remove my admin access and save" }),
      );

      expect(
        (
          await screen.findAllByText(
            /At least one active System Admin must remain/,
          )
        ).length,
      ).toBeGreaterThan(0);
      expect(screen.getByRole("dialog")).toBeTruthy();
      expect(retryHydrationMock).not.toHaveBeenCalled();
    });

    it("keeps System Admin institution-wide when adding department roles to an admin account", async () => {
      listAccounts([adminAccount("ada@vsu.edu.ph")]);
      renderPage();
      await screen.findByText("Ada Admin");
      clickAccountAction("Ada Admin", "Edit");
      await screen.findByRole("dialog");

      fireEvent.click(screen.getByRole("checkbox", { name: "Adviser" }));
      fireEvent.click(
        screen.getByRole("checkbox", { name: "Department Head" }),
      );
      await chooseOption("Faculty", "Faculty of Computing");
      await chooseOption("Department", "Computer Science");
      fireEvent.click(screen.getByRole("button", { name: "Save changes" }));

      await waitFor(() => expect(patchMock).toHaveBeenCalledOnce());
      expect(patchMock.mock.calls[0][1].body).toEqual({
        full_name: "Ada Admin",
        role: "admin",
        role_assignments: [
          { role: "admin", faculty_id: null, department_id: null },
          {
            role: "adviser",
            faculty_id: "faculty-1",
            department_id: "department-1",
          },
          {
            role: "department_head",
            faculty_id: "faculty-1",
            department_id: "department-1",
          },
        ],
        faculty_id: "faculty-1",
        department_id: "department-1",
        status: "active",
      });
      expect(retryHydrationMock).not.toHaveBeenCalled();
    });

    it("lets an admin account without department roles leave its organization empty", async () => {
      listAccounts([adminAccount("ada@vsu.edu.ph")]);
      renderPage();
      await screen.findByText("Ada Admin");
      clickAccountAction("Ada Admin", "Edit");
      await screen.findByRole("dialog");

      expect(
        screen.getByText(
          /Optional\. System Admin access stays institution-wide/,
        ),
      ).toBeTruthy();
      fireEvent.click(screen.getByRole("button", { name: "Save changes" }));

      await waitFor(() => expect(patchMock).toHaveBeenCalledOnce());
      expect(patchMock.mock.calls[0][1].body).toMatchObject({
        role: "admin",
        role_assignments: [
          { role: "admin", faculty_id: null, department_id: null },
        ],
        faculty_id: null,
        department_id: null,
      });
    });
  });

  describe("action errors", () => {
    const pendingInvite = {
      ...account,
      profile: {
        ...account.profile,
        id: "profile-pending",
        full_name: "Pat Pending",
        email: "pat.pending@vsu.edu.ph",
        status: "invited" as const,
        invitation_status: "pending" as const,
      },
    };
    const declinedInvite = {
      ...pendingInvite,
      profile: {
        ...pendingInvite.profile,
        id: "profile-declined",
        full_name: "Dee Declined",
        email: "dee.declined@vsu.edu.ph",
        invitation_status: "declined" as const,
      },
    };

    function listAccounts(accounts: unknown[]) {
      getMock.mockImplementation((path: string) =>
        Promise.resolve({
          data:
            path === "/functions/v1/accounts"
              ? accounts
              : path === "/rest/v1/faculty"
                ? faculties
                : path === "/rest/v1/department"
                  ? departments
                  : [],
          response: new Response(),
        }),
      );
    }

    it("shows a failed edit only inside the dialog and clears it when the dialog closes", async () => {
      patchMock.mockRejectedValue(new Error("The account could not be saved."));
      renderPage();
      await screen.findByText("Alex Adviser");
      clickAccountAction("Alex Adviser", "Edit");
      await screen.findByRole("dialog");
      fireEvent.click(screen.getByRole("button", { name: "Save changes" }));

      expect(
        await screen.findAllByText("The account could not be saved."),
      ).toHaveLength(1);
      expect(
        screen
          .getByRole("dialog")
          .textContent?.includes("The account could not be saved."),
      ).toBe(true);

      fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
      await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
      expect(screen.queryByText("The account could not be saved.")).toBeNull();

      clickAccountAction("Alex Adviser", "Edit");
      await screen.findByRole("dialog");
      expect(screen.queryByText("The account could not be saved.")).toBeNull();
    });

    it("shows a failed revoke only inside its dialog and clears it when the dialog closes", async () => {
      listAccounts([pendingInvite]);
      postMock.mockRejectedValue(new Error("The invitation is already used."));
      renderPage();
      await screen.findByText("Pat Pending");
      clickAccountAction("Pat Pending", "Revoke");
      fireEvent.click(
        await screen.findByRole("button", { name: "Revoke invitation" }),
      );

      expect(
        await screen.findAllByText("The invitation is already used."),
      ).toHaveLength(1);

      fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
      await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
      expect(screen.queryByText("The invitation is already used.")).toBeNull();

      clickAccountAction("Pat Pending", "Revoke");
      await screen.findByRole("dialog");
      expect(screen.queryByText("The invitation is already used.")).toBeNull();
    });

    it("keeps a failed resend visible on the page, since resend has no dialog", async () => {
      listAccounts([declinedInvite]);
      postMock.mockRejectedValue(
        new Error("The invitation could not be sent."),
      );
      renderPage();
      await screen.findByText("Dee Declined");
      clickAccountAction("Dee Declined", "Resend");

      const alert = await screen.findByText(
        "The invitation could not be sent.",
      );
      expect(alert.closest('[role="alert"]')).toBeTruthy();
      expect(screen.queryByRole("dialog")).toBeNull();
    });
  });

  it("allows resending declined, expired, and revoked invitations while keeping revoke pending-only", async () => {
    const declinedStudent = {
      ...account,
      profile: {
        ...account.profile,
        id: "profile-declined",
        role: "student" as const,
        roles: ["student"] as const,
        full_name: "Declined Student",
        email: "declined.student@vsu.edu.ph",
        status: "invited" as const,
        invitation_status: "declined" as const,
      },
      role_assignments: [
        {
          id: "role-declined",
          profile_id: "profile-declined",
          role: "student" as const,
          faculty_id: "faculty-1",
          department_id: "department-1",
          created_at: "2026-01-01T00:00:00Z",
        },
      ],
    };
    getMock.mockImplementation((path: string) =>
      Promise.resolve({
        data:
          path === "/functions/v1/accounts"
            ? [declinedStudent]
            : path === "/rest/v1/faculty"
              ? faculties
              : departments,
        response: new Response(),
      }),
    );

    renderPage();
    await screen.findByText("Declined Student");
    const trigger = screen.getByRole("button", {
      name: "Actions for Declined Student",
    });
    trigger.focus();
    fireEvent.keyDown(trigger, { key: "Enter", code: "Enter" });

    const resendItem = await screen.findByRole("menuitem", { name: "Resend" });
    const revokeItem = screen.getByRole("menuitem", { name: "Revoke" });
    expect(resendItem.getAttribute("aria-disabled")).not.toBe("true");
    expect(revokeItem.getAttribute("aria-disabled")).toBe("true");

    fireEvent.click(resendItem);
    await waitFor(() => {
      expect(postMock).toHaveBeenCalledWith(
        "/functions/v1/accounts/{profile_id}/resend-invite",
        expect.objectContaining({
          params: { path: { profile_id: "profile-declined" } },
        }),
      );
    });
  });
});

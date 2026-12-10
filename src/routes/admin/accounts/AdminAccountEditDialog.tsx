import { useState, type FormEvent } from "react";
import { FormField } from "@/components/features/form-field";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { ApiSchema } from "@/lib/api";
import {
  accountRoles,
  getAccountRoles,
  profileStatuses,
  type AccountRole,
} from "./admin-accounts-model";

type Account = ApiSchema<"AccountSummary">;
type Faculty = Pick<ApiSchema<"Faculty">, "id" | "name">;
type Department = Pick<ApiSchema<"Department">, "id" | "name" | "faculty_id">;

export function AdminAccountEditDialog({
  account,
  faculties,
  departments,
  submitting,
  submissionError,
  isCurrentAccount = false,
  onOpenChange,
  onSubmit,
}: {
  account: Account;
  faculties: readonly Faculty[];
  departments: readonly Department[];
  submitting: boolean;
  submissionError: string | null;
  /** True when this is the signed-in admin's own account. */
  isCurrentAccount?: boolean;
  onOpenChange: (open: boolean) => void;
  onSubmit: (request: ApiSchema<"AdminProfileUpdate">) => Promise<void>;
}) {
  const [fullName, setFullName] = useState(account.profile.full_name);
  const [primaryRole, setPrimaryRole] = useState<AccountRole>(
    account.profile.role,
  );
  const [additionalRoles, setAdditionalRoles] = useState<AccountRole[]>(
    getAccountRoles(account).filter(
      (role) =>
        role !== account.profile.role &&
        !(role === "student" && account.profile.role !== "student"),
    ),
  );
  const [status, setStatus] = useState(account.profile.status);
  const initialAssignment =
    account.role_assignments?.find(
      (assignment) => assignment.role === account.profile.role,
    ) ?? account.role_assignments?.[0];
  // A System Admin grant has no organization, so fall back to the account's own
  // organization and then to any other role that has one.
  const scopedAssignment = account.role_assignments?.find(
    (assignment) => assignment.faculty_id || assignment.department_id,
  );
  const [facultyId, setFacultyId] = useState(
    initialAssignment?.faculty_id ??
      account.student_organization?.faculty_id ??
      account.profile.faculty_id ??
      scopedAssignment?.faculty_id ??
      "",
  );
  const [departmentId, setDepartmentId] = useState(
    initialAssignment?.department_id ??
      account.student_organization?.department_id ??
      account.profile.department_id ??
      scopedAssignment?.department_id ??
      "",
  );
  const [validationError, setValidationError] = useState<string | null>(null);
  const [scopeEdited, setScopeEdited] = useState(false);
  const [confirmedAdminRemoval, setConfirmedAdminRemoval] = useState(false);
  const roles = [primaryRole, ...additionalRoles];
  const needsFaculty = roles.some((role) =>
    ["adviser", "department_head", "department_staff", "dean"].includes(role),
  );
  const needsDepartment = roles.some((role) =>
    ["department_head", "department_staff"].includes(role),
  );
  // A System Admin account may optionally record its own faculty and department.
  const isAdminAccount = primaryRole === "admin";
  const showOrganization = needsFaculty || isAdminAccount;
  const showDepartmentSelector =
    needsDepartment || roles.includes("adviser") || isAdminAccount;
  const removingOwnAdminRole =
    isCurrentAccount &&
    getAccountRoles(account).includes("admin") &&
    !roles.includes("admin");
  const visibleDepartments = departments.filter(
    (department) => !facultyId || department.faculty_id === facultyId,
  );

  function toggleRole(role: AccountRole, checked: boolean) {
    if (role === "student" && primaryRole !== "student") return;
    setAdditionalRoles((current) =>
      checked
        ? Array.from(new Set([...current, role]))
        : current.filter((assignedRole) => assignedRole !== role),
    );
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const name = fullName.trim();
    if (!name || name.length > 150) {
      setValidationError("Enter a name between 1 and 150 characters.");
      return;
    }
    if (needsFaculty && !facultyId) {
      setValidationError("Select a faculty for the assigned roles.");
      return;
    }
    if (needsDepartment && !departmentId) {
      setValidationError("Select a department for the assigned roles.");
      return;
    }
    const department = departments.find((item) => item.id === departmentId);
    if (departmentId && department && facultyId !== department.faculty_id) {
      setValidationError("Choose a department in the selected faculty.");
      return;
    }
    if (
      scopeEdited &&
      primaryRole !== "admin" &&
      (account.role_assignments ?? []).filter(
        (assignment) => assignment.role === primaryRole,
      ).length > 1
    ) {
      setValidationError(
        "This role has multiple assignments. Its scope cannot be changed here.",
      );
      return;
    }
    if (removingOwnAdminRole && !confirmedAdminRemoval) {
      setValidationError(
        "Confirm that you understand you will lose System Admin access.",
      );
      return;
    }

    setValidationError(null);
    const request: ApiSchema<"AdminProfileUpdate"> = {
      full_name: name,
      role: primaryRole,
      role_assignments: roles.flatMap<ApiSchema<"RoleAssignmentInput">>(
        (role) => {
          // System Admin access is institution-wide: its grant has no organization.
          if (role === "admin") {
            return [{ role, faculty_id: null, department_id: null }];
          }
          const existing = (account.role_assignments ?? []).filter(
            (assignment) => assignment.role === role,
          );
          const selectedScope = {
            role,
            faculty_id: facultyId || null,
            department_id: role === "dean" ? null : departmentId || null,
          };
          if (existing.length === 0) return [selectedScope];
          return existing.map((assignment, index) =>
            scopeEdited && index === 0 && role === primaryRole
              ? selectedScope
              : {
                  role,
                  faculty_id: assignment.faculty_id ?? null,
                  department_id: assignment.department_id ?? null,
                },
          );
        },
      ),
      // The account's own organization; only an admin account stores it separately.
      ...(isAdminAccount
        ? { faculty_id: facultyId || null, department_id: departmentId || null }
        : {}),
      status,
    };
    void onSubmit(request);
  }

  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Edit account</DialogTitle>
          <DialogDescription>
            Update the account profile, status, and institution-wide role
            assignments.
          </DialogDescription>
        </DialogHeader>
        <form className="grid gap-5" onSubmit={submit} noValidate>
          {(submissionError || validationError) && (
            <div
              role="alert"
              className="rounded-md border border-destructive/30 bg-card px-4 py-3 text-sm text-destructive"
            >
              {submissionError ?? validationError}
            </div>
          )}
          <FormField label="Full name" htmlFor="edit-account-full-name">
            <Input
              id="edit-account-full-name"
              maxLength={150}
              value={fullName}
              onChange={(event) => setFullName(event.currentTarget.value)}
            />
          </FormField>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Primary role" htmlFor="edit-account-primary-role">
              <Select
                value={primaryRole}
                onValueChange={(value) => {
                  const nextRole = accountRoles.find(
                    (option) => option.value === value,
                  )?.value;
                  if (!nextRole) return;
                  setPrimaryRole(nextRole);
                  setAdditionalRoles((current) =>
                    current.filter((role) => role !== nextRole),
                  );
                }}
              >
                <SelectTrigger
                  id="edit-account-primary-role"
                  className="w-full"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {accountRoles.map((option) => (
                    <SelectItem key={option.value} value={option.value}>
                      {option.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FormField>
            <FormField label="Account status" htmlFor="edit-account-status">
              <Select
                disabled={isCurrentAccount}
                value={status}
                onValueChange={(value) => {
                  const nextStatus = profileStatuses.find(
                    (option) => option.value === value,
                  )?.value;
                  if (nextStatus) setStatus(nextStatus);
                }}
              >
                <SelectTrigger id="edit-account-status" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {profileStatuses.map((option) => (
                    <SelectItem key={option.value} value={option.value}>
                      {option.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FormField>
          </div>
          {isCurrentAccount && (
            <p className="-mt-3 text-xs text-muted-foreground">
              You can change your own roles, but not your own account status.
            </p>
          )}
          <fieldset className="grid gap-2">
            <legend className="text-[13px] font-semibold text-muted-foreground">
              Additional roles
            </legend>
            <div className="grid gap-2 sm:grid-cols-2">
              {accountRoles
                .filter(
                  (option) =>
                    option.value !== primaryRole &&
                    !(option.value === "student" && primaryRole !== "student"),
                )
                .map((option) => {
                  const id = `edit-account-role-${option.value}`;
                  return (
                    <label
                      key={option.value}
                      htmlFor={id}
                      className="flex items-center gap-2 text-sm"
                    >
                      <Checkbox
                        id={id}
                        checked={additionalRoles.includes(option.value)}
                        onCheckedChange={(checked) =>
                          toggleRole(option.value, checked === true)
                        }
                      />
                      {option.label}
                    </label>
                  );
                })}
            </div>
          </fieldset>
          {showOrganization && (
            <div className="grid gap-4 sm:grid-cols-2">
              {isAdminAccount && !needsFaculty && (
                <p className="text-xs text-muted-foreground sm:col-span-2">
                  Optional. System Admin access stays institution-wide; the
                  faculty and department only describe this account.
                </p>
              )}
              <FormField label="Faculty" htmlFor="edit-account-faculty">
                <Select
                  value={facultyId}
                  onValueChange={(value) => {
                    setScopeEdited(true);
                    setFacultyId(value);
                    setDepartmentId("");
                  }}
                >
                  <SelectTrigger id="edit-account-faculty" className="w-full">
                    <SelectValue placeholder="Select a faculty" />
                  </SelectTrigger>
                  <SelectContent>
                    {faculties.map((faculty) => (
                      <SelectItem key={faculty.id} value={faculty.id}>
                        {faculty.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </FormField>
              {showDepartmentSelector && (
                <FormField label="Department" htmlFor="edit-account-department">
                  <Select
                    value={departmentId}
                    onValueChange={(value) => {
                      setScopeEdited(true);
                      setDepartmentId(value);
                    }}
                  >
                    <SelectTrigger
                      id="edit-account-department"
                      className="w-full"
                      disabled={!facultyId}
                    >
                      <SelectValue placeholder="Select a department" />
                    </SelectTrigger>
                    <SelectContent>
                      {visibleDepartments.map((department) => (
                        <SelectItem key={department.id} value={department.id}>
                          {department.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </FormField>
              )}
            </div>
          )}
          {removingOwnAdminRole && (
            <div
              role="alert"
              className="grid gap-3 rounded-md border border-destructive/30 bg-card px-4 py-3 text-sm"
            >
              <p>
                <span className="font-semibold text-destructive">
                  You are removing your own System Admin role.
                </span>{" "}
                After saving, you will lose access to System Admin pages,
                including account management. Another System Admin will have to
                restore it.
              </p>
              <label
                htmlFor="edit-account-confirm-admin-removal"
                className="flex items-center gap-2"
              >
                <Checkbox
                  id="edit-account-confirm-admin-removal"
                  checked={confirmedAdminRemoval}
                  onCheckedChange={(checked) =>
                    setConfirmedAdminRemoval(checked === true)
                  }
                />
                I understand I will lose System Admin access.
              </label>
            </div>
          )}
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={submitting}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={
                submitting || (removingOwnAdminRole && !confirmedAdminRemoval)
              }
            >
              {submitting
                ? "Saving changes…"
                : removingOwnAdminRole
                  ? "Remove my admin access and save"
                  : "Save changes"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

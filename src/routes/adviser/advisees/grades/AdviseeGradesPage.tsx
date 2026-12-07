import {
  AccountSkeleton,
  LinesSkeleton,
} from "@/components/features/loading-skeletons";
import { GRADES_SKELETON_SAMPLE } from "../../adviser.skeleton-samples";
import { notify } from "@/lib/notify";
import { useState } from "react";
import { Link, useParams } from "react-router";
import { AdviserPage } from "../../Adviser";
import {
  completeInc,
  correctGrade,
  correctIncCompletion,
  getIncResolution,
  getGrades,
} from "../checklist/record.api";
import { useScopedRequest } from "../use-scoped-request";
import { useAuth } from "@/hooks/use-auth";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { REASON_MAX_LENGTH } from "@/lib/validation/limits";
import { ChevronDownIcon, LockIcon, PencilIcon } from "@/components/icons";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { Kicker } from "@/components/ui/kicker";
import { StatusBadge, type Status } from "@/components/ui/status-badge";
import { Truncate } from "@/components/ui/truncate";
import {
  Dialog,
  DialogTrigger,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { ApiSchema } from "@/lib/api";
import { GradeSelect } from "../../GradeSelect";
import {
  gradeInputSchema,
  gradeReasonSchema,
  midtermGradeInputSchema,
} from "../../record-grades/inc-completion.schema";

const statuses: Record<ApiSchema<"AttemptStatus">, Status> = {
  passed: "passed",
  failed: "failed",
  inc: "inc",
  dr: "dr",
  na: "na",
  currently_enrolled: "enrolled",
};
function GradeAction({
  studentId,
  attempt,
  course,
  studentName,
  onSaved,
}: {
  studentId: string;
  attempt: ApiSchema<"AttemptResult">;
  course: string;
  studentName?: string;
  onSaved: () => void;
}) {
  const inc =
    attempt.recorded_status === "inc" && attempt.completion_grade == null;
  const completedInc =
    attempt.recorded_status === "inc" && attempt.completion_grade != null;
  const [open, setOpen] = useState(false);
  const [grade, setGrade] = useState("");
  const [midterm, setMidterm] = useState("");
  const [finalGrade, setFinalGrade] = useState("");
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const effectiveMidterm =
    midterm || (attempt.midterm_status === "dr" ? "dr" : "");
  const resolution = useScopedRequest(
    JSON.stringify([studentId, attempt.id]),
    open && completedInc,
    () => getIncResolution(studentId, attempt.id),
  );
  // Opening or closing the dialog clears its error, so a reopened dialog never
  // shows a message from an earlier attempt.
  function changeOpen(next: boolean) {
    setOpen(next);
    setError("");
  }
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    const parsedReason = gradeReasonSchema.safeParse(reason);
    if (!parsedReason.success) {
      setError(parsedReason.error.issues[0]?.message ?? "Enter a reason.");
      return;
    }
    const parseCorrectionGrade = (value: string, schema = gradeInputSchema) =>
      value === "inc" || value === "dr"
        ? { success: true as const, data: value }
        : value
          ? schema.safeParse(value)
          : null;
    const parsedGrades =
      inc || completedInc
        ? [grade ? gradeInputSchema.safeParse(grade) : null]
        : [
            parseCorrectionGrade(midterm, midtermGradeInputSchema),
            finalGrade ? parseCorrectionGrade(finalGrade) : null,
          ];
    const invalidGrade = parsedGrades.find(
      (result) => result && result.success === false,
    );
    if (invalidGrade?.success === false) {
      setError(
        invalidGrade.error.issues[0]?.message ?? "Choose a valid grade.",
      );
      return;
    }
    const midtermGrade = parsedGrades[0]?.success
      ? (parsedGrades[0].data as number | "inc" | "dr")
      : undefined;
    const finalGradeValue = parsedGrades[1]?.success
      ? (parsedGrades[1].data as number | "inc" | "dr")
      : undefined;
    setSaving(true);
    try {
      if (inc) {
        if (typeof midtermGrade !== "number")
          throw new Error("Choose a valid completion grade.");
        await completeInc(studentId, attempt, midtermGrade, parsedReason.data);
      } else if (completedInc && resolution.data) {
        if (typeof midtermGrade !== "number")
          throw new Error("Choose a valid completion grade.");
        await correctIncCompletion(
          studentId,
          attempt.id,
          midtermGrade,
          parsedReason.data,
          resolution.data.updated_at,
        );
      } else if (!completedInc && (midterm || finalGrade)) {
        if (midterm && finalGrade)
          await correctGrade(
            studentId,
            attempt,
            midtermGrade!,
            parsedReason.data,
            "midterm",
            finalGradeValue!,
          );
        else
          await correctGrade(
            studentId,
            attempt,
            midtermGrade ?? finalGradeValue!,
            parsedReason.data,
            midterm ? "midterm" : "final",
          );
      } else throw new Error("Select a grade to correct.");
      changeOpen(false);
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to save grade.");
    } finally {
      setSaving(false);
    }
  }
  return (
    <Dialog open={open} onOpenChange={changeOpen}>
      <DialogTrigger asChild>
        <Button variant={inc ? "default" : "outline"} size="sm">
          {inc ? "Resolve INC" : "Correct grade"}
        </Button>
      </DialogTrigger>
      <DialogContent className="gap-0 overflow-hidden p-0">
        <DialogHeader className="border-b p-5">
          <DialogTitle>{inc ? "Resolve INC" : "Correct grade"}</DialogTitle>
          <DialogDescription>
            {course}
            {studentName && ` · ${studentName}`}
            {inc && attempt.inc_deadline
              ? ` · Deadline ${attempt.inc_deadline}`
              : ""}
          </DialogDescription>
        </DialogHeader>
        {completedInc && !resolution.data && !resolution.error && (
          <LinesSkeleton lines={2} label="Loading completion…" />
        )}
        {resolution.error && <p role="alert">{resolution.error}</p>}
        <form onSubmit={submit}>
          <div className="grid gap-4 p-5">
            {inc ? (
              <label className="grid gap-1">
                Completion grade
                <GradeSelect
                  required
                  value={grade}
                  onChange={(e) => setGrade(e.target.value)}
                />
              </label>
            ) : (
              <>
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="grid gap-1">
                    Midterm grade
                    <GradeSelect
                      stage="midterm"
                      allowDrop
                      disabled={completedInc}
                      value={midterm}
                      onChange={(e) => {
                        const value = e.target.value;
                        setMidterm(value);
                        if (value === "dr") setFinalGrade("dr");
                        else if (midterm === "dr") setFinalGrade("");
                      }}
                    />
                  </label>
                  <label className="grid gap-1">
                    Final grade
                    <GradeSelect
                      includeStatuses={!completedInc}
                      disableDrop={effectiveMidterm !== "dr"}
                      disabled={effectiveMidterm === "dr"}
                      value={completedInc ? grade : finalGrade}
                      onChange={(e) =>
                        completedInc
                          ? setGrade(e.target.value)
                          : setFinalGrade(e.target.value)
                      }
                    />
                  </label>
                </div>
                {completedInc && (
                  <p className="text-xs text-muted-foreground">
                    This final grade is an INC completion. Its midterm grade
                    cannot be changed here.
                  </p>
                )}
              </>
            )}
            <label className="grid gap-1">
              {inc ? "Reason" : "Reason for change"}
              <Textarea
                className="min-h-20"
                placeholder="Required. This is written to the audit log."
                required
                maxLength={REASON_MAX_LENGTH}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
              />
            </label>
            {error && <p role="alert">{error}</p>}
          </div>
          <div className="flex justify-end gap-2 border-t bg-muted/40 p-4">
            <Button
              type="button"
              variant="ghost"
              disabled={saving}
              onClick={() => changeOpen(false)}
            >
              Cancel
            </Button>
            <Button
              disabled={
                saving ||
                !reason.trim() ||
                (completedInc && !resolution.data) ||
                (inc || completedInc ? !grade : !midterm && !finalGrade)
              }
              type="submit"
            >
              {saving ? "Saving…" : "Save grade"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
export default function AdviseeGradesPage() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const [revision, setRevision] = useState(0);
  const [collapsed, setCollapsed] = useState<Set<string>>(() => new Set());
  const key = JSON.stringify([user?.id, id, revision]);
  const { data: loadedData, error } = useScopedRequest(
    key,
    !!user?.id && !!id,
    () => getGrades(id!),
  );
  // While loading, the skeleton is measured from sample content.
  const data = loadedData ?? (error ? undefined : GRADES_SKELETON_SAMPLE);
  const allCollapsed =
    !!data?.terms.length &&
    data.terms.every((term) => collapsed.has(term.school_term_id));
  return (
    <AdviserPage title="Grades" tab="grades" sample={false}>
      <AccountSkeleton
        id="AdviseeGradesPage-2"
        loading={!loadedData && !error}
        measured
        label="Loading grades…"
      >
        {error && (
          <div role="alert">
            <p>{error}</p>
            <Button variant="outline" onClick={() => setRevision((n) => n + 1)}>
              Try again
            </Button>
          </div>
        )}
        {data && (
          <>
            {!data.canEdit && (
              <p className="mb-4">Historical record: read-only.</p>
            )}
            <div className="mb-4 flex flex-wrap justify-end gap-3">
              {!!data.terms.length && (
                <Button
                  variant="outline"
                  onClick={() =>
                    setCollapsed(
                      allCollapsed
                        ? new Set()
                        : new Set(data.terms.map((t) => t.school_term_id)),
                    )
                  }
                >
                  {allCollapsed ? "Expand all" : "Collapse all"}
                </Button>
              )}
              {data.canEdit && id && (
                <Button asChild>
                  <Link
                    to={`/adviser/encode-grades?student=${encodeURIComponent(id)}`}
                  >
                    <PencilIcon />
                    Encode grades
                  </Link>
                </Button>
              )}
            </div>
            {!data.terms.length && <p>No grades recorded.</p>}
            {data.terms.map((term) => {
              const schoolTerm = data.schoolTerms?.find(
                (item) => item.id === term.school_term_id,
              );
              const today = new Date();
              const localDate = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
              const pastSemester =
                !!schoolTerm?.ends_on && schoolTerm.ends_on < localDate;
              const totalUnits = term.attempts.reduce(
                (sum, attempt) => sum + attempt.units_attempted,
                0,
              );
              const passedUnits = term.attempts
                .filter((attempt) => attempt.effective_status === "passed")
                .reduce((sum, attempt) => sum + attempt.units_attempted, 0);
              const failedUnits = term.attempts
                .filter(
                  (attempt) =>
                    (attempt.completion_grade ??
                      attempt.final_grade ??
                      (attempt.is_lapsed_inc ? 5 : 0)) > 3,
                )
                .reduce((sum, attempt) => sum + attempt.units_attempted, 0);
              return (
                <Collapsible
                  key={term.school_term_id}
                  open={!collapsed.has(term.school_term_id)}
                  onOpenChange={(open) =>
                    setCollapsed((previous) => {
                      const next = new Set(previous);
                      if (open) next.delete(term.school_term_id);
                      else next.add(term.school_term_id);
                      return next;
                    })
                  }
                  className="mb-4 overflow-hidden rounded-md border border-border bg-card"
                >
                  <CollapsibleTrigger className="flex w-full flex-wrap items-center gap-4 px-5 py-4 text-left hover:bg-secondary/40">
                    <span className="min-w-0 flex-1">
                      <span className="block font-semibold">
                        {term.school_year} · {term.term_type}
                      </span>
                      <span className="mt-1 block text-xs text-muted-foreground">
                        Term GWA {term.gwa?.toFixed(2) ?? "—"} · {failedUnits}{" "}
                        failed units
                        {schoolTerm
                          ? schoolTerm.is_locked
                            ? schoolTerm.override_flag
                              ? " · Locked term (override active)"
                              : " · Locked term"
                            : " · Open term"
                          : ""}
                        {schoolTerm?.is_locked && (
                          <LockIcon className="ml-1 inline-block size-3" />
                        )}
                      </span>
                    </span>
                    <span className="flex items-center gap-5 text-right sm:gap-7">
                      <span>
                        <Kicker className="block text-[10px]">
                          Passed units
                        </Kicker>
                        <span className="font-heading font-bold text-primary">
                          {passedUnits}/{totalUnits}
                        </span>
                      </span>
                      <span>
                        <Kicker className="block text-[10px]">
                          Total units
                        </Kicker>
                        <span className="font-heading font-bold text-primary">
                          {totalUnits}
                        </span>
                      </span>
                      <span>
                        <Kicker className="block text-[10px]">
                          Semester GWA
                        </Kicker>
                        <span className="font-heading font-bold text-primary">
                          {term.gwa?.toFixed(2) ?? "—"}
                        </span>
                      </span>
                      <ChevronDownIcon
                        className={`size-4 text-muted-foreground transition-transform ${collapsed.has(term.school_term_id) ? "-rotate-90" : ""}`}
                        aria-hidden
                      />
                    </span>
                  </CollapsibleTrigger>
                  <CollapsibleContent>
                    <Table
                      responsive
                      className="md:min-w-[900px] md:table-fixed"
                    >
                      <colgroup className="hidden md:table-column-group">
                        <col style={{ width: "36%" }} />
                        <col style={{ width: "5%" }} />
                        <col style={{ width: "10%" }} />
                        <col style={{ width: "18%" }} />
                        <col style={{ width: "14%" }} />
                        <col style={{ width: "17%" }} />
                      </colgroup>
                      <TableHeader className="bg-secondary">
                        <TableRow>
                          {[
                            "Course",
                            "Units",
                            "Midterm",
                            "Final / completion",
                            "Status",
                            "Action",
                          ].map((header) => (
                            <TableHead
                              key={header}
                              className="text-[11.5px] font-semibold tracking-[0.1em] text-muted-2 uppercase"
                            >
                              {header}
                            </TableHead>
                          ))}
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {term.attempts.map((r) => {
                          const o = data.offerings.find(
                            (o) => o.id === r.course_offering_id,
                          );
                          const c = data.courses.find(
                            (c) => c.id === o?.course_id,
                          );
                          return (
                            <TableRow key={r.id}>
                              <TableCell label="Course">
                                <b className="block">
                                  {c?.code ?? "Course unavailable"}
                                </b>
                                <Truncate
                                  text={c?.title ?? r.course_offering_id}
                                  className="max-w-64 text-xs text-muted-foreground"
                                />
                              </TableCell>
                              <TableCell label="Units">
                                {r.units_attempted}
                              </TableCell>
                              <TableCell label="Midterm">
                                {r.midterm_grade ?? r.midterm_status ?? "—"}
                              </TableCell>
                              <TableCell label="Final / completion">
                                {r.completion_grade ?? r.final_grade ?? "—"}
                              </TableCell>
                              <TableCell label="Status">
                                <StatusBadge
                                  status={statuses[r.effective_status]}
                                />
                                {r.is_lapsed_inc && (
                                  <span className="block">INC lapsed</span>
                                )}
                                {r.is_repeated && (
                                  <span className="block">
                                    Repeated · excluded from cumulative GWA
                                  </span>
                                )}
                              </TableCell>
                              <TableCell label="Action">
                                {data.canEdit &&
                                pastSemester &&
                                !(
                                  r.recorded_status === "inc" &&
                                  r.completion_grade == null
                                ) ? (
                                  <span className="text-xs text-muted-foreground">
                                    Past semester
                                  </span>
                                ) : data.canEdit ? (
                                  <GradeAction
                                    key={`${user?.id}:${id}:${r.id}`}
                                    studentId={id!}
                                    studentName={data.studentName}
                                    attempt={r}
                                    course={
                                      c
                                        ? `${c.code} · ${c.title}`
                                        : r.course_offering_id
                                    }
                                    onSaved={() => {
                                      notify.success("Grade saved.");
                                      setRevision((n) => n + 1);
                                    }}
                                  />
                                ) : (
                                  "—"
                                )}
                              </TableCell>
                            </TableRow>
                          );
                        })}
                      </TableBody>
                    </Table>
                  </CollapsibleContent>
                </Collapsible>
              );
            })}
          </>
        )}
      </AccountSkeleton>
    </AdviserPage>
  );
}

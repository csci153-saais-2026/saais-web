import { useMemo } from "react";
import { useInfiniteQuery } from "@tanstack/react-query";
import type { ApiSchema } from "@/lib/api";
import { toManilaDayKey } from "@/routes/dean/audit-log/audit-date";
import {
  DEAN_AUDIT_PAGE_SIZE,
  getDeanAuditLogEntries,
} from "@/routes/dean/audit-log/audit-log.api";
import { useDeanFaculty } from "@/routes/dean/shared/use-dean-faculty";
import type { DeanAuditAction, DeanAuditEntry } from "@/routes/dean/types";

const dateFormatter = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Manila",
  day: "2-digit",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

const CATEGORY_ACTIONS: Record<
  ApiSchema<"AuditActionCategory">,
  DeanAuditAction
> = {
  view: "View",
  record_view: "View",
  export: "View",
  sign_in: "Sign-in",
  change: "Change",
  grade_update: "Change",
  plan_save: "Change",
  note_change: "Change",
  override: "Change",
  auth_account: "Change",
  catalog_term: "Change",
};

/** A missing or unrecognised category counts as a change, so none is understated. */
export function toDeanAuditAction(
  category: ApiSchema<"AuditActionCategory"> | null | undefined,
): DeanAuditAction {
  return (category && CATEGORY_ACTIONS[category]) || "Change";
}

export type MappedDeanAuditEntry = DeanAuditEntry & { dayKey: string };

function toDeanAuditEntry(
  entry: ApiSchema<"AuditLogEntry">,
): MappedDeanAuditEntry {
  const created = new Date(entry.created_at);
  const dayKey = toManilaDayKey(entry.created_at);
  const studentDisplay =
    entry.student_number || entry.student_name
      ? [entry.student_number, entry.student_name].filter(Boolean).join(" · ")
      : "—";

  return {
    id: entry.id,
    timestamp: Number.isNaN(created.getTime())
      ? entry.created_at
      : dateFormatter.format(created),
    occurredAt: entry.created_at,
    actor: entry.actor_name,
    action: toDeanAuditAction(entry.action_category),
    student: studentDisplay,
    studentId: entry.student_id,
    studentNumber: entry.student_number,
    details: entry.details_summary,
    dayKey,
  };
}

export function useDeanAuditLog() {
  const entriesQuery = useInfiniteQuery({
    queryKey: ["dean", "audit-log"],
    initialPageParam: 0,
    queryFn: ({ signal, pageParam }) =>
      getDeanAuditLogEntries(signal, undefined, pageParam),
    getNextPageParam: (lastPage, _pages, lastOffset) =>
      lastPage.length === DEAN_AUDIT_PAGE_SIZE
        ? lastOffset + DEAN_AUDIT_PAGE_SIZE
        : undefined,
  });

  const facultyQuery = useDeanFaculty();

  const entries = useMemo(() => {
    const entriesById = new Map<string, ApiSchema<"AuditLogEntry">>();
    for (const page of entriesQuery.data?.pages ?? []) {
      for (const entry of page) {
        if (!entriesById.has(entry.id)) entriesById.set(entry.id, entry);
      }
    }
    return [...entriesById.values()].map(toDeanAuditEntry);
  }, [entriesQuery.data?.pages]);

  const isLoading = entriesQuery.isLoading || facultyQuery.isLoading;
  const isError =
    entriesQuery.isLoadingError ||
    (entriesQuery.isRefetchError && !entriesQuery.isFetchNextPageError) ||
    facultyQuery.isError;
  const isFacultyUnavailable =
    !isLoading && !isError && !facultyQuery.facultyName;

  const refetch = () => {
    void Promise.all([entriesQuery.refetch(), facultyQuery.refetch()]);
  };

  const loadOlderEntries = () => {
    void entriesQuery.fetchNextPage();
  };

  return {
    entries,
    hasData: Boolean(entriesQuery.data),
    hasNextPage: entriesQuery.hasNextPage,
    facultyName: facultyQuery.facultyName,
    isLoading,
    isError,
    isFetchingNextPage: entriesQuery.isFetchingNextPage,
    isFetchNextPageError: entriesQuery.isFetchNextPageError,
    isFacultyUnavailable,
    loadOlderEntries,
    refetch,
  };
}

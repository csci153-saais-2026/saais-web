import { PageSkeleton } from "@/components/features/loading-skeletons";
import { SectionErrorBoundary } from "@/components/features/section-error-boundary";
import { lazy, Suspense } from "react";
import { Navigate, Route, Routes } from "react-router";
import { NotFoundPage } from "@/routes/NotFoundPage";

const DeanReportsPage = lazy(
  () => import("@/routes/dean/reports/DeanReportsPage"),
);
const DeanStudentsPage = lazy(
  () => import("@/routes/dean/students/DeanStudentsPage"),
);
const DeanAuditLogPage = lazy(
  () => import("@/routes/dean/audit-log/DeanAuditLogPage"),
);

export default function DeanPortal() {
  return (
    <Suspense fallback={<PageSkeleton label="Loading…" />}>
      <Routes>
        <Route index element={<Navigate to="reports" replace />} />
        <Route
          path="reports"
          element={
            <SectionErrorBoundary label="faculty reports page">
              <DeanReportsPage />
            </SectionErrorBoundary>
          }
        />
        <Route path="students" element={<DeanStudentsPage />} />
        <Route
          path="students/*"
          element={<Navigate to="/dean/students" replace />}
        />
        <Route path="audit-log" element={<DeanAuditLogPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </Suspense>
  );
}

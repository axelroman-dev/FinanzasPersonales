import { Suspense } from "react";
import { ReportsView } from "@/components/reports/reports-view";
import { PageSkeleton } from "@/components/shared/page-states";

export default function ReportsPage() {
  // useSearchParams (fechas) necesita un Suspense para el prerender
  return (
    <Suspense fallback={<PageSkeleton width="max-w-6xl" />}>
      <ReportsView />
    </Suspense>
  );
}

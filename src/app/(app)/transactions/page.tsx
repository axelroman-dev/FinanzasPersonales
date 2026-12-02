import { Suspense } from "react";
import { TransactionsView } from "@/components/transactions/transactions-view";
import { PageSkeleton } from "@/components/shared/page-states";

export default function TransactionsPage() {
  // useSearchParams (filtros) necesita un Suspense para el prerender
  return (
    <Suspense fallback={<PageSkeleton />}>
      <TransactionsView />
    </Suspense>
  );
}

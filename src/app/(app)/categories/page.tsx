import { Suspense } from "react";
import { CategoriesView } from "@/components/categories/categories-view";
import { PageSkeleton } from "@/components/shared/page-states";

export default function CategoriesPage() {
  // useSearchParams (?selected=) necesita un Suspense para el prerender
  return (
    <Suspense fallback={<PageSkeleton />}>
      <CategoriesView />
    </Suspense>
  );
}

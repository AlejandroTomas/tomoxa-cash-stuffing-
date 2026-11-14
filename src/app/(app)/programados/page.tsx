import type { Metadata } from "next";
import { Suspense } from "react";
import { SchedulesPage } from "@/features/ledger/components/schedules/SchedulesPage";

export const metadata: Metadata = { title: "Programados" };

export default function Page() {
  // `?nuevo=1` (desde la paleta) usa useSearchParams: necesita su límite de Suspense.
  return (
    <Suspense>
      <SchedulesPage />
    </Suspense>
  );
}

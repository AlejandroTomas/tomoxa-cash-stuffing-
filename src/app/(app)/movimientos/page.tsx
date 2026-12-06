import type { Metadata } from "next";
import { Suspense } from "react";
import { MovementsPage } from "@/features/ledger/components/movements/MovementsPage";

export const metadata: Metadata = { title: "Movimientos" };

export default function Page() {
  // `?categoria=<id>` usa useSearchParams: necesita su límite de Suspense.
  return (
    <Suspense>
      <MovementsPage />
    </Suspense>
  );
}

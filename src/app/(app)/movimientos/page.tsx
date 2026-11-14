import type { Metadata } from "next";
import { MovementsPage } from "@/features/ledger/components/movements/MovementsPage";

export const metadata: Metadata = { title: "Movimientos" };

export default function Page() {
  return <MovementsPage />;
}

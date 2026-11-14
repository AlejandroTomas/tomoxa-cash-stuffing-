import type { Metadata } from "next";
import { ReportsPage } from "@/features/ledger/components/reports/ReportsPage";

export const metadata: Metadata = { title: "Reportes" };

export default function Page() {
  return <ReportsPage />;
}

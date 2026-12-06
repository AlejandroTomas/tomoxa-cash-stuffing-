import type { Metadata } from "next";
import { ReconcilePage } from "@/features/ledger/components/money/ReconcilePage";

export const metadata: Metadata = { title: "Cuadrar mi dinero" };

export default function Page() {
  return <ReconcilePage />;
}

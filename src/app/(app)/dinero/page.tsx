import type { Metadata } from "next";
import { MoneyPage } from "@/features/ledger/components/money/MoneyPage";

export const metadata: Metadata = { title: "Efectivo, débito y tarjetas" };

export default function Page() {
  return <MoneyPage />;
}

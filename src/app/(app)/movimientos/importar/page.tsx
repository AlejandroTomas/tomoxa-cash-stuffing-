import type { Metadata } from "next";
import { ImportStatementPage } from "@/features/ledger/components/movements/ImportStatementPage";

export const metadata: Metadata = { title: "Importar estado de cuenta" };

export default function Page() {
  return <ImportStatementPage />;
}

import type { Metadata } from "next";
import { AccountsPage } from "@/features/ledger/components/accounts/AccountsPage";

export const metadata: Metadata = { title: "Cuentas y tarjetas" };

export default function Page() {
  return <AccountsPage />;
}

import type { Metadata } from "next";
import { SettingsPage } from "@/features/ledger/components/settings/SettingsPage";

export const metadata: Metadata = { title: "Ajustes" };

export default function Page() {
  return <SettingsPage />;
}

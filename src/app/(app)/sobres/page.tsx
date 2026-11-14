import type { Metadata } from "next";
import { EnvelopesSection } from "@/features/organizer-3d/components/EnvelopesSection";

export const metadata: Metadata = { title: "Sobres" };

export default function EnvelopesPage() {
  return <EnvelopesSection />;
}

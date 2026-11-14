import type { Metadata } from "next";
import { OrganizerExperience } from "@/features/organizer-3d/components/OrganizerExperience";

export const metadata: Metadata = { title: "Sobres" };

export default function EnvelopesPage() {
  return <OrganizerExperience />;
}

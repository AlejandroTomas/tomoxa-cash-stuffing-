import { permanentRedirect } from "next/navigation";

/** El organizador ahora es la sección Sobres. */
export default function OrganizerPage() {
  permanentRedirect("/sobres");
}

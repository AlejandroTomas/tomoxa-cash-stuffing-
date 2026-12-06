import { permanentRedirect } from "next/navigation";

/** El organizador 3D ya no existe: el inicio es la semana. */
export default function OrganizerPage() {
  permanentRedirect("/");
}

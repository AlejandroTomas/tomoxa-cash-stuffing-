import { permanentRedirect } from "next/navigation";

/** Los sobres ahora son categorías. */
export default function EnvelopesPage() {
  permanentRedirect("/categorias");
}

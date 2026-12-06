import { permanentRedirect } from "next/navigation";

/** Cuentas y tarjetas ahora es Dinero. */
export default function AccountsPage() {
  permanentRedirect("/dinero");
}

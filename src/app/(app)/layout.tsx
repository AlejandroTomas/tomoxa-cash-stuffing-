import { Workspace } from "@/features/workspace/components/Workspace";

/** Todas las pantallas con sesión: dentro de la ventana (menú, barra y paleta ⌘K). */
export default function AppLayout({ children }: { children: React.ReactNode }) {
  return <Workspace>{children}</Workspace>;
}

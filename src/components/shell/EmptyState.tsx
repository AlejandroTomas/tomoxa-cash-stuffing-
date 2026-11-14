import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

/** Estado vacío: ícono en un tile suave, una frase y la acción que lo resuelve. */
export function EmptyState({ icon: Icon, title, text, action }: { icon: LucideIcon; title: string; text?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 px-6 py-10 text-center">
      <span aria-hidden="true" className="grid size-10 place-items-center rounded-lg bg-fill text-foreground">
        <Icon className="size-5" strokeWidth={1.75} />
      </span>
      <p className="font-medium text-foreground">{title}</p>
      {text && <p className="max-w-sm text-sm text-muted-foreground">{text}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}

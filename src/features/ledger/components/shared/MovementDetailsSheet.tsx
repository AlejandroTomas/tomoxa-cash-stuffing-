"use client";

import { Undo2 } from "lucide-react";
import { Amount } from "@/components/figures/Amount";
import { Button } from "@/components/ui/button";
import { Credenza, CredenzaContent, CredenzaDescription, CredenzaFooter, CredenzaHeader, CredenzaTitle } from "@/components/ui/responsive-dialog";
import { selectMemberNames } from "@/features/auth/selector";
import { useAppSelector } from "@/hooks/useReduxHooks";
import { cn } from "@/lib/utils";
import { parseLocalDate } from "@/utils/localDate";
import { MOVEMENT_KIND_LABELS, movementDetails } from "../../domain/details";
import { selectAccounts, selectBalances, selectCategories, selectMovements, selectStashes } from "../../selector";
import { MovementIcon, movementSign, movementTotal, showsPlus, type MovementNames } from "./MovementRow";
import { useCancelMovement } from "./useCancelMovement";

const longDate = new Intl.DateTimeFormat("es-MX", { weekday: "long", day: "numeric", month: "long", year: "numeric" });

/**
 * El detalle de un movimiento (hoja inferior en el teléfono): la cifra grande,
 * de dónde salió y a dónde fue, quién lo registró y, si aplica, cancelarlo.
 */
export function MovementDetailsSheet({ movementId, onOpenChange }: { movementId: string | null; onOpenChange: (open: boolean) => void }) {
  const movements = useAppSelector(selectMovements);
  const accounts = useAppSelector(selectAccounts);
  const categories = useAppSelector(selectCategories);
  const stashes = useAppSelector(selectStashes);
  const balances = useAppSelector(selectBalances);
  const members = useAppSelector(selectMemberNames);
  const confirmCancel = useCancelMovement();
  const movement = movements.find((candidate) => candidate.id === movementId) ?? null;
  const names: MovementNames = { accounts, categories, stashes, movements, members };

  return (
    <Credenza open={movement !== null} onOpenChange={onOpenChange}>
      <CredenzaContent className="sm:max-w-md">
        {movement && (
          <>
            <CredenzaHeader className="items-start gap-3 text-left">
              <div className="flex items-center gap-3">
                <MovementIcon movement={movement} names={names} size="lg" />
                <div className="min-w-0">
                  <CredenzaTitle className="text-lg leading-6">{movement.concept}</CredenzaTitle>
                  <CredenzaDescription className="text-sm first-letter:uppercase">{longDate.format(parseLocalDate(movement.date))}</CredenzaDescription>
                </div>
              </div>
              <Amount
                minor={movementTotal(movement, movements) * (movementSign(movement) || 1)}
                signed={showsPlus(movement)}
                size="lg"
                tone={balances.reversed[movement.id] ? "muted" : "default"}
                cents
                className={cn(balances.reversed[movement.id] && "line-through", movement.kind === "income" && !balances.reversed[movement.id] && "text-success")}
              />
            </CredenzaHeader>

            <dl className="flex flex-col rounded-xl bg-fill px-4">
              {[
                { label: "Tipo", value: balances.reversed[movement.id] ? `${MOVEMENT_KIND_LABELS[movement.kind]} · cancelado` : MOVEMENT_KIND_LABELS[movement.kind] },
                ...movementDetails(movement, { accounts, categories, stashes, movements }),
                ...(movement.createdBy ? [{ label: "Registró", value: members[movement.createdBy] ?? movement.createdBy }] : []),
              ].map((row) => (
                <div key={row.label} className="flex items-baseline justify-between gap-4 border-b border-divider py-3 last:border-0">
                  <dt className="shrink-0 text-sm text-muted-foreground">{row.label}</dt>
                  <dd className="text-right text-[0.9375rem] font-medium">{row.value}</dd>
                </div>
              ))}
            </dl>

            {!balances.reversed[movement.id] && movement.kind !== "reversal" && (
              <CredenzaFooter>
                <Button
                  variant="outline"
                  className="w-full rounded-lg text-destructive hover:text-destructive sm:w-auto"
                  onClick={() => {
                    onOpenChange(false);
                    confirmCancel(movement);
                  }}
                >
                  <Undo2 /> Cancelar movimiento
                </Button>
              </CredenzaFooter>
            )}
          </>
        )}
      </CredenzaContent>
    </Credenza>
  );
}

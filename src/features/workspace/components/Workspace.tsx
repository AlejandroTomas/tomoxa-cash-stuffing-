"use client";

import { useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTheme } from "next-themes";
import { ArrowLeftRight, CalendarClock, ChartColumn, CreditCard, FileUp, FolderOpen, Landmark, LayoutDashboard, LogOut, Moon, Plus, Receipt, Repeat, Settings, Sun, Wallet } from "lucide-react";
import { AhorroxaMark } from "@/components/brand/AhorroxaMark";
import { AppShell } from "@/components/shell/AppShell";
import type { PaletteItem } from "@/components/shell/types";
import { Button } from "@/components/ui/button";
import { toast } from "@/core/toast";
import { logout } from "@/features/auth/authSlice";
import { selectSessionUser } from "@/features/auth/selector";
import { usePaymentReminders } from "@/features/ledger/components/PaymentReminders";
import { RecordMovementDialog, type RecordDefaults } from "@/features/ledger/components/RecordMovementDialog";
import { LedgerActionsContext, type LedgerActions, type MoveProposal } from "@/features/ledger/components/shared/ledgerActions";
import { StartDialog } from "@/features/ledger/components/shared/StartDialog";
import { formatMinor } from "@/features/ledger/domain/money";
import { selectLedgerAlerts } from "@/features/ledger/selector";
import { MoveMoneyDialog } from "@/features/organizer-3d/components/MoveMoneyDialog";
import { useLedgerData } from "@/features/organizer-3d/components/useLedgerData";
import { useAppDispatch, useAppSelector } from "@/hooks/useReduxHooks";
import { useToday } from "@/hooks/useToday";
import { AlertsMenu } from "./AlertsMenu";
import { navigation } from "./navigation";
import { UserMenu } from "./UserMenu";
import { useLedgerSync } from "./useLedgerSync";

/**
 * El espacio de trabajo: la ventana (menú, barra, paleta ⌘K) con los datos del
 * libro compartido, la sincronización entre dispositivos, los avisos y los
 * diálogos globales (registrar, mover dinero, cómo empezar).
 */
export function Workspace({ children }: { children: ReactNode }) {
  useLedgerSync();
  usePaymentReminders();
  const dispatch = useAppDispatch();
  const router = useRouter();
  const { resolvedTheme, setTheme } = useTheme();
  const today = useToday();
  const user = useAppSelector(selectSessionUser);
  const alerts = useAppSelector((state) => selectLedgerAlerts(state, today));
  const { envelopes, checkDraft, record } = useLedgerData();

  const [recordOpen, setRecordOpen] = useState(false);
  const [recordDefaults, setRecordDefaults] = useState<RecordDefaults>({});
  const [move, setMove] = useState<MoveProposal | null>(null);

  const actions = useMemo<LedgerActions>(
    () => ({
      openRecord: (defaults = {}) => {
        setRecordDefaults(defaults);
        setRecordOpen(true);
      },
      openMove: (proposal = {}) => setMove(proposal),
    }),
    [],
  );

  const badges = {
    accounts: alerts.filter((alert) => alert.href === "/cuentas").length,
    scheduled: alerts.filter((alert) => alert.href === "/programados" && alert.tone !== "info").length,
  };
  const sections = navigation(badges);

  const palette: PaletteItem[] = [
    { id: "record-expense", group: "Acciones", label: "Registrar gasto", description: "Con débito, efectivo o tarjeta (también a meses o dividido)", icon: Receipt, keywords: "gasto compra pagar", run: () => actions.openRecord({ kind: "expense" }) },
    { id: "record-income", group: "Acciones", label: "Registrar ingreso", description: "Nómina, depósito o efectivo que entra", icon: Wallet, keywords: "ingreso nomina sueldo", run: () => actions.openRecord({ kind: "income" }) },
    { id: "move", group: "Acciones", label: "Mover dinero entre sobres", description: "Apartar o reacomodar", icon: ArrowLeftRight, keywords: "asignar apartar sobre", run: () => actions.openMove() },
    { id: "pay-card", group: "Acciones", label: "Pagar tarjeta", icon: CreditCard, keywords: "tarjeta credito pago", run: () => actions.openRecord({ kind: "cardPayment" }) },
    { id: "transfer", group: "Acciones", label: "Depósito o retiro", description: "Entre débito y efectivo", icon: Landmark, keywords: "cajero retiro deposito", run: () => actions.openRecord({ kind: "accountTransfer" }) },
    { id: "import", group: "Acciones", label: "Importar estado de cuenta", description: "CSV de tu banco", icon: FileUp, keywords: "csv banco importar", run: () => router.push("/movimientos/importar") },
    { id: "schedule", group: "Acciones", label: "Nuevo pago programado", description: "Renta, servicios, suscripciones", icon: Repeat, keywords: "recurrente suscripcion", run: () => router.push("/programados?nuevo=1") },
    {
      id: "theme",
      group: "Acciones",
      label: resolvedTheme === "dark" ? "Tema claro" : "Tema oscuro",
      icon: resolvedTheme === "dark" ? Sun : Moon,
      keywords: "tema oscuro claro",
      run: () => setTheme(resolvedTheme === "dark" ? "light" : "dark"),
    },
    {
      id: "logout",
      group: "Acciones",
      label: "Cerrar sesión",
      icon: LogOut,
      run: () => {
        void dispatch(logout())
          .unwrap()
          .finally(() => {
            router.replace("/login");
            router.refresh();
          });
      },
    },
    ...[
      { href: "/", label: "Resumen", icon: LayoutDashboard },
      { href: "/sobres", label: "Sobres", icon: FolderOpen },
      { href: "/movimientos", label: "Movimientos", icon: ArrowLeftRight },
      { href: "/cuentas", label: "Cuentas y tarjetas", icon: Landmark },
      { href: "/programados", label: "Programados", icon: CalendarClock },
      { href: "/reportes", label: "Reportes", icon: ChartColumn },
      { href: "/ajustes", label: "Ajustes", icon: Settings },
    ].map(({ href, label, icon }): PaletteItem => ({ id: `go:${href}`, group: "Ir a", label, icon, run: () => router.push(href) })),
  ];

  const name = (id?: string) => envelopes.find((envelope) => envelope.id === id)?.name ?? "";

  return (
    <LedgerActionsContext.Provider value={actions}>
      <AppShell
        sections={sections}
        palette={palette}
        brand={
          <Link href="/" className="flex items-center gap-2 rounded-lg text-[0.95rem] font-semibold tracking-tight outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50">
            <AhorroxaMark className="size-7" />
            Ahorroxa
          </Link>
        }
        topbarEnd={
          <>
            <AlertsMenu alerts={alerts} />
            <UserMenu user={user} />
          </>
        }
        fab={
          <Button size="icon" className="size-14 rounded-full shadow-float" aria-label="Registrar movimiento" onClick={() => actions.openRecord()}>
            <Plus className="size-6" />
          </Button>
        }
      >
        {children}
      </AppShell>
      <StartDialog />
      <RecordMovementDialog open={recordOpen} onOpenChange={setRecordOpen} defaults={recordDefaults} />
      {envelopes.length > 0 && (
        <MoveMoneyDialog
          open={move !== null}
          onOpenChange={(open) => !open && setMove(null)}
          envelopes={envelopes}
          defaultFrom={move?.from ?? envelopes[0].id}
          defaultTo={move?.to}
          defaultAmountMinor={move?.amountMinor}
          checkDraft={checkDraft}
          onConfirm={(draft) => {
            void record(draft)
              .then(() => toast.success(`Moviste ${formatMinor(draft.amountMinor)} de ${name(draft.envelopeId)} a ${name(draft.toEnvelopeId)}.`))
              .catch(() => undefined);
          }}
        />
      )}
    </LedgerActionsContext.Provider>
  );
}

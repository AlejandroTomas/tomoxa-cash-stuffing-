"use client";

import { useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTheme } from "next-themes";
import { ArrowLeftRight, CalendarClock, ChartColumn, CreditCard, FileUp, Landmark, LayoutDashboard, LogOut, Moon, PiggyBank, Plus, Receipt, Repeat, Scale, Settings, Shapes, Sun, Wallet } from "lucide-react";
import { AhorroxaMark } from "@/components/brand/AhorroxaMark";
import { AppShell } from "@/components/shell/AppShell";
import type { PaletteItem } from "@/components/shell/types";
import { logout } from "@/features/auth/authSlice";
import { selectSessionUser } from "@/features/auth/selector";
import { usePaymentReminders } from "@/features/ledger/components/PaymentReminders";
import { RecordMovementDialog, type RecordDefaults } from "@/features/ledger/components/RecordMovementDialog";
import { MovementDetailsSheet } from "@/features/ledger/components/shared/MovementDetailsSheet";
import { LedgerActionsContext, type LedgerActions } from "@/features/ledger/components/shared/ledgerActions";
import { StartDialog } from "@/features/ledger/components/shared/StartDialog";
import { selectLedgerAlerts } from "@/features/ledger/selector";
import { useAppDispatch, useAppSelector } from "@/hooks/useReduxHooks";
import { useToday } from "@/hooks/useToday";
import { primeKeyboard } from "@/utils/keyboard";
import { AlertsMenu } from "./AlertsMenu";
import { MOBILE_TABS, navigation } from "./navigation";
import { UserMenu } from "./UserMenu";
import { useLedgerSync } from "./useLedgerSync";

/**
 * El espacio de trabajo: la ventana (menú, barra, paleta ⌘K) con los datos del
 * libro compartido, la sincronización entre dispositivos, los avisos y los
 * diálogos globales (registrar y cómo empezar).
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
  const [recordOpen, setRecordOpen] = useState(false);
  const [recordDefaults, setRecordDefaults] = useState<RecordDefaults>({});
  const [movementId, setMovementId] = useState<string | null>(null);

  const actions = useMemo<LedgerActions>(
    () => ({
      openRecord: (defaults = {}) => {
        // iPhone: abre el teclado numérico en el mismo toque (la hoja lo pasa al monto).
        primeKeyboard("decimal");
        setRecordDefaults(defaults);
        setRecordOpen(true);
      },
      openMovement: setMovementId,
    }),
    [],
  );

  const badges = {
    money: alerts.filter((alert) => alert.href === "/dinero").length,
    categories: alerts.filter((alert) => alert.href === "/categorias").length,
    scheduled: alerts.filter((alert) => alert.href === "/programados" && alert.tone !== "info").length,
  };
  const sections = navigation(badges);

  const palette: PaletteItem[] = [
    { id: "record-expense", group: "Acciones", label: "Registrar gasto", description: "Con efectivo, débito o tarjeta (también a meses o dividido)", icon: Receipt, keywords: "gasto compra pagar", run: () => actions.openRecord({ kind: "expense" }) },
    { id: "record-income", group: "Acciones", label: "Registrar ingreso", description: "Nómina o efectivo que entra", icon: Wallet, keywords: "ingreso nomina sueldo", run: () => actions.openRecord({ kind: "income" }) },
    { id: "transfer", group: "Acciones", label: "Retiro o depósito", description: "Entre débito y efectivo", icon: Landmark, keywords: "cajero retiro deposito", run: () => actions.openRecord({ kind: "transfer" }) },
    { id: "pay-card", group: "Acciones", label: "Pagar tarjeta", icon: CreditCard, keywords: "tarjeta credito pago", run: () => actions.openRecord({ kind: "cardPayment" }) },
    { id: "set-aside", group: "Acciones", label: "Apartar dinero", description: "Ahorros y otros apartados, en efectivo o débito", icon: PiggyBank, keywords: "ahorro apartar guardar", run: () => actions.openRecord({ kind: "setAside" }) },
    { id: "reconcile", group: "Acciones", label: "Cuadrar mi dinero", description: "Cuenta lo real y la app se ajusta (sin borrar historial)", icon: Scale, keywords: "cuadrar contar ajustar conteo cero", run: () => router.push("/dinero/cuadrar") },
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
      { href: "/", label: "Mi semana", icon: LayoutDashboard },
      { href: "/movimientos", label: "Movimientos", icon: ArrowLeftRight },
      { href: "/dinero", label: "Efectivo, débito y tarjetas", icon: Wallet },
      { href: "/categorias", label: "Categorías y topes", icon: Shapes },
      { href: "/programados", label: "Programados", icon: CalendarClock },
      { href: "/reportes", label: "Reportes", icon: ChartColumn },
      { href: "/ajustes", label: "Ajustes", icon: Settings },
    ].map(({ href, label, icon }): PaletteItem => ({ id: `go:${href}`, group: "Ir a", label, icon, run: () => router.push(href) })),
  ];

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
        mobileNav={{
          tabs: MOBILE_TABS,
          action: { label: "Registrar", ariaLabel: "Registrar gasto", icon: Plus, onClick: () => actions.openRecord({ kind: "expense" }) },
        }}
      >
        {children}
      </AppShell>
      <StartDialog />
      <RecordMovementDialog open={recordOpen} onOpenChange={setRecordOpen} defaults={recordDefaults} />
      <MovementDetailsSheet movementId={movementId} onOpenChange={(open) => !open && setMovementId(null)} />
    </LedgerActionsContext.Provider>
  );
}

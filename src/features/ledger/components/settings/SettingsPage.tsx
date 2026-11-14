"use client";

import { Page, PageHeader } from "@/components/shell/Page";
import { SegmentedControl } from "@/components/shell/SegmentedControl";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { toast } from "@/core/toast";
import { ErrorsSection } from "@/features/diagnostics/components/ErrorsSection";
import { selectMembers, selectSessionUser } from "@/features/auth/selector";
import { useAppDispatch, useAppSelector } from "@/hooks/useReduxHooks";
import { saveLedgerSettings } from "../../ledgerSlice";
import { selectLedgerSettings } from "../../selector";
import { ReminderSettings } from "../PaymentReminders";
import { BackupSection } from "./BackupSection";

/** Preferencias, avisos, respaldo y con quién se comparte el libro. */
export function SettingsPage() {
  const dispatch = useAppDispatch();
  const settings = useAppSelector(selectLedgerSettings);
  const user = useAppSelector(selectSessionUser);
  const members = useAppSelector(selectMembers);

  const setWeekStart = async (value: "0" | "1") => {
    try {
      await dispatch(saveLedgerSettings({ ...settings, weekStartsOn: value === "0" ? 0 : 1 })).unwrap();
      toast.success(value === "0" ? "La semana empieza en domingo." : "La semana empieza en lunes.");
    } catch {
      // El middleware ya mostró el error.
    }
  };

  return (
    <Page className="max-w-3xl">
      <PageHeader crumbs={["Sistema"]} title="Ajustes" description="Preferencias del libro compartido y de este dispositivo." />

      <Card>
        <CardHeader>
          <CardTitle>Preferencias</CardTitle>
          <CardDescription>Aplican para todos los que comparten el libro.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-sm font-medium">La semana empieza en</p>
            <p className="text-xs text-muted-foreground">Para los presupuestos semanales y el calendario.</p>
          </div>
          <SegmentedControl
            label="Inicio de semana"
            value={String(settings.weekStartsOn) as "0" | "1"}
            onChange={(value) => void setWeekStart(value)}
            options={[
              { value: "1", label: "Lunes" },
              { value: "0", label: "Domingo" },
            ]}
          />
        </CardContent>
      </Card>

      <Card>
        <CardContent>
          <ReminderSettings />
        </CardContent>
      </Card>

      <Card>
        <CardContent>
          <BackupSection />
        </CardContent>
      </Card>

      <Card id="errores" className="scroll-mt-20">
        <CardContent>
          <ErrorsSection />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Libro compartido</CardTitle>
          <CardDescription>Quienes pueden entrar. Sin registro: los usuarios se definen en el servidor (AUTH_USERS).</CardDescription>
        </CardHeader>
        <CardContent>
          <ul className="divide-y divide-divider text-sm">
            {members.map((member) => (
              <li key={member.username} className="flex items-center justify-between py-2.5">
                <span className="font-medium">{member.name}</span>
                <span className="text-xs text-muted-foreground">
                  @{member.username}
                  {member.username === user?.username && " · tú"}
                </span>
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>
    </Page>
  );
}

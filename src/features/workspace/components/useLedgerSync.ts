"use client";

import { useEffect } from "react";
import { registerUnauthenticatedHandler } from "@/core/http/client";
import { loadSession } from "@/features/auth/authSlice";
import { loadLedger, refreshLedger } from "@/features/ledger/ledgerSlice";
import { useAppDispatch } from "@/hooks/useReduxHooks";

/** Cada cuánto se vuelve a leer el libro mientras la app está a la vista. */
const REFRESH_MS = 30_000;

/**
 * Carga la sesión y el libro compartido, y lo mantiene al día: al volver a la
 * app, al recuperar la red y cada 30 s mientras está visible (lo que registró
 * el otro usuario o el otro dispositivo aparece solo). Si la sesión vence,
 * manda a /login.
 */
export function useLedgerSync() {
  const dispatch = useAppDispatch();

  useEffect(() => {
    registerUnauthenticatedHandler(() => {
      if (window.location.pathname !== "/login") window.location.assign(`/login?next=${encodeURIComponent(window.location.pathname)}`);
    });
    void dispatch(loadSession());
    void dispatch(loadLedger());

    const refresh = () => {
      if (document.visibilityState === "visible") void dispatch(refreshLedger());
    };
    const timer = window.setInterval(refresh, REFRESH_MS);
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("online", refresh);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("online", refresh);
    };
  }, [dispatch]);
}

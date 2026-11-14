"use client";

import { useEffect, useState } from "react";
import { toLocalIsoDate } from "@/utils/localDate";

/** Hoy ("YYYY-MM-DD"). Se actualiza al volver a la app y cada hora (si quedó abierta de un día para otro). */
export function useToday(): string {
  const [today, setToday] = useState(() => toLocalIsoDate(new Date()));
  useEffect(() => {
    const refresh = () => {
      if (document.visibilityState === "visible") setToday(toLocalIsoDate(new Date()));
    };
    const timer = window.setInterval(refresh, 60 * 60 * 1000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, []);
  return today;
}

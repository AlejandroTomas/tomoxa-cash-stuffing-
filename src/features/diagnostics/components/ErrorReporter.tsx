"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { registerErrorSink } from "@/core/logger";
import { isNoise, shouldCapture } from "../domain/clientError";
import { BEAT_MS, errorOutbox } from "../services/errorOutbox.service";
/** Reintento de subida de lo pendiente. */
const FLUSH_MS = 60_000;
/** Espera tras un error antes de subirlo (junta los que llegan seguidos). */
const FLUSH_DELAY_MS = 2_000;

const errorName = (value: unknown) => (value instanceof Error ? value.name : typeof value === "string" ? "Error" : typeof value);
const errorMessage = (value: unknown) => (value instanceof Error ? value.message : typeof value === "string" ? value : String(value));

/**
 * Captura de errores en el navegador (va en `Providers`, una sola vez): lo que
 * pasa por `reportError`, las excepciones y promesas sin atrapar, y las veces
 * que la página murió de golpe. Todo va a la outbox del dispositivo y se sube
 * al servidor en cuanto hay sesión y red. Se ven en Ajustes → Errores.
 */
export function ErrorReporter() {
  const pathname = usePathname();

  useEffect(() => {
    const visible = () => document.visibilityState === "visible";
    const canSend = () => window.location.pathname !== "/login";
    let flushTimer: number | undefined;
    const flushSoon = () => {
      window.clearTimeout(flushTimer);
      flushTimer = window.setTimeout(() => {
        if (canSend()) void errorOutbox.flush();
      }, FLUSH_DELAY_MS);
    };

    // La visita anterior murió mientras se veía → se registra antes de marcar esta.
    errorOutbox.checkPreviousCrash();
    if (visible()) errorOutbox.markAlive();

    const unregister = registerErrorSink((report) => {
      if (!shouldCapture(report)) return;
      errorOutbox.capture({
        kind: report.context === "app.error-boundary" ? "render" : "error",
        context: report.context,
        name: report.name,
        message: report.message ?? "",
        stack: report.stack,
        code: report.code,
        debugMessage: report.debugMessage,
        details: report.details,
      });
      flushSoon();
    });

    const onError = (event: ErrorEvent) => {
      const message = event.message || errorMessage(event.error);
      if (isNoise(message)) return;
      errorOutbox.capture({
        kind: "unhandled",
        context: "window.error",
        name: errorName(event.error ?? message),
        message,
        stack: event.error instanceof Error && event.error.stack ? event.error.stack : `${event.filename}:${event.lineno}:${event.colno}`,
      });
      flushSoon();
    };
    const onRejection = (event: PromiseRejectionEvent) => {
      const message = errorMessage(event.reason);
      if (isNoise(message)) return;
      errorOutbox.capture({
        kind: "rejection",
        context: "window.unhandledrejection",
        name: errorName(event.reason),
        message,
        stack: event.reason instanceof Error ? event.reason.stack : undefined,
      });
      flushSoon();
    };

    // Ocultarse o cerrarse de forma normal borra la marca; volver a verse la pone.
    const onVisibility = () => {
      if (visible()) {
        errorOutbox.markAlive();
        if (canSend()) void errorOutbox.flush();
      } else {
        errorOutbox.markClean();
      }
    };
    const onPageHide = () => errorOutbox.markClean();
    const onPageShow = () => visible() && errorOutbox.markAlive();
    const onOnline = () => canSend() && void errorOutbox.flush();

    window.addEventListener("error", onError);
    window.addEventListener("unhandledrejection", onRejection);
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", onPageHide);
    window.addEventListener("pageshow", onPageShow);
    window.addEventListener("online", onOnline);
    // Latido mientras se ve; antes de latir revisa si otra pestaña dejó de hacerlo.
    const beat = window.setInterval(() => {
      if (!visible()) return;
      errorOutbox.sweepStale();
      errorOutbox.markAlive();
    }, BEAT_MS);
    const retry = window.setInterval(() => canSend() && void errorOutbox.flush(), FLUSH_MS);
    if (canSend()) void errorOutbox.flush();

    return () => {
      unregister();
      window.removeEventListener("error", onError);
      window.removeEventListener("unhandledrejection", onRejection);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", onPageHide);
      window.removeEventListener("pageshow", onPageShow);
      window.removeEventListener("online", onOnline);
      window.clearInterval(beat);
      window.clearInterval(retry);
      window.clearTimeout(flushTimer);
      // Desmontar (o el doble montaje de desarrollo) no es un cierre de golpe.
      errorOutbox.markClean();
    };
  }, []);

  // La marca lleva la pantalla actual: si muere, se sabe dónde estaba.
  useEffect(() => {
    if (document.visibilityState === "visible") errorOutbox.markAlive();
  }, [pathname]);

  return null;
}

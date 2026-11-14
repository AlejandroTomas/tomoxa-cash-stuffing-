import type { Metadata } from "next";
import { Suspense } from "react";
import { LoginScreen } from "@/features/auth/components/LoginScreen";

export const metadata: Metadata = { title: "Entrar" };

export default function LoginPage() {
  // useSearchParams (a dónde volver) necesita su límite de Suspense.
  return (
    <Suspense>
      <LoginScreen />
    </Suspense>
  );
}

"use client";

import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Eye, EyeOff, LogIn } from "lucide-react";
import { AhorroxaMark } from "@/components/brand/AhorroxaMark";
import { BrandRibbon } from "@/components/brand/BrandRibbon";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAppDispatch } from "@/hooks/useReduxHooks";
import { login } from "../authSlice";

const schema = z.object({
  username: z.string().trim().min(1, "Escribe tu usuario."),
  password: z.string().min(1, "Escribe tu contraseña."),
});
type LoginForm = z.infer<typeof schema>;

/** A dónde volver después de entrar: solo rutas internas (nunca otro sitio). */
function safeNext(next: string | null): string {
  return next && next.startsWith("/") && !next.startsWith("//") ? next : "/";
}

/** Entrar con usuario y contraseña. No hay registro: los dos usuarios ya existen. */
export function LoginScreen() {
  const dispatch = useAppDispatch();
  const router = useRouter();
  const params = useSearchParams();
  const [error, setError] = useState<string | null>(null);
  const [show, setShow] = useState(false);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginForm>({ resolver: zodResolver(schema), defaultValues: { username: "", password: "" } });

  const onSubmit = async (form: LoginForm) => {
    setError(null);
    try {
      await dispatch(login(form)).unwrap();
      router.replace(safeNext(params.get("next")));
      router.refresh();
    } catch (rejection) {
      setError((rejection as { message?: string }).message ?? "No se pudo iniciar sesión.");
    }
  };

  return (
    <main className="relative isolate grid min-h-dvh place-items-center overflow-hidden bg-background px-4 py-10">
      <BrandRibbon className="inset-0 -z-10" />
      <div className="w-full max-w-sm">
        <div className="mb-6 flex flex-col items-center gap-3 text-center">
          <AhorroxaMark className="size-14" />
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-foreground">Ahorroxa</h1>
            <p className="text-sm text-muted-foreground">Tus sobres, en todos tus dispositivos.</p>
          </div>
        </div>
        <form onSubmit={handleSubmit(onSubmit)} noValidate className="flex flex-col gap-4 rounded-2xl bg-card p-6 shadow-card">
          <div className="space-y-1.5">
            <Label htmlFor="username" className="text-xs text-muted-foreground">
              Usuario
            </Label>
            <Input
              id="username"
              autoComplete="username"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              aria-invalid={Boolean(errors.username)}
              aria-describedby={errors.username ? "username-error" : undefined}
              className="h-10 rounded-lg border-transparent bg-fill shadow-none focus-visible:bg-card"
              {...register("username")}
            />
            {errors.username && (
              <p id="username-error" className="text-xs text-destructive">
                {errors.username.message}
              </p>
            )}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="password" className="text-xs text-muted-foreground">
              Contraseña
            </Label>
            <div className="relative">
              <Input
                id="password"
                type={show ? "text" : "password"}
                autoComplete="current-password"
                aria-invalid={Boolean(errors.password)}
                aria-describedby={errors.password ? "password-error" : undefined}
                className="h-10 rounded-lg border-transparent bg-fill pr-10 shadow-none focus-visible:bg-card"
                {...register("password")}
              />
              <button
                type="button"
                onClick={() => setShow((value) => !value)}
                aria-label={show ? "Ocultar contraseña" : "Mostrar contraseña"}
                className="absolute inset-y-0 right-0 grid w-10 place-items-center rounded-r-lg text-muted-foreground outline-none hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50"
              >
                {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
              </button>
            </div>
            {errors.password && (
              <p id="password-error" className="text-xs text-destructive">
                {errors.password.message}
              </p>
            )}
          </div>
          {error && (
            <p role="alert" className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
              {error}
            </p>
          )}
          <Button type="submit" size="lg" className="mt-1 w-full rounded-lg" disabled={isSubmitting}>
            <LogIn /> {isSubmitting ? "Entrando…" : "Entrar"}
          </Button>
        </form>
        <p className="mt-4 text-center text-xs text-muted-foreground">App personal: no hay registro. Si olvidaste tu contraseña, genera una nueva con <code className="font-mono">pnpm users</code>.</p>
      </div>
    </main>
  );
}

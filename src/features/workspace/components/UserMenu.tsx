"use client";

import { useRouter } from "next/navigation";
import { useTheme } from "next-themes";
import { LogOut, Monitor, Moon, Settings, Sun } from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { initials, type SessionUser } from "@/features/auth/domain/types";
import { logout } from "@/features/auth/authSlice";
import { useAppDispatch } from "@/hooks/useReduxHooks";
import { useIsClient } from "@/hooks/useIsClient";

/** Avatar con saludo: tema, ajustes y cerrar sesión. */
export function UserMenu({ user }: { user: SessionUser | null }) {
  const dispatch = useAppDispatch();
  const router = useRouter();
  const { theme, setTheme } = useTheme();
  const mounted = useIsClient();

  const signOut = async () => {
    try {
      await dispatch(logout()).unwrap();
    } finally {
      router.replace("/login");
      router.refresh();
    }
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger className="flex items-center gap-2 rounded-lg px-1 py-1 text-sm outline-none hover:bg-fill focus-visible:ring-[3px] focus-visible:ring-ring/50" aria-label="Tu cuenta">
        <span className="hidden md:inline">
          Hola, <span className="bg-gradient-brand bg-clip-text font-semibold text-transparent">{user?.name ?? ""}</span>
        </span>
        <span aria-hidden="true" className="grid size-8 place-items-center rounded-full bg-primary text-xs font-semibold text-foreground">
          {user ? initials(user.name) : ""}
        </span>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-52 rounded-xl shadow-float">
        <DropdownMenuLabel className="font-normal">
          <span className="block text-sm font-semibold">{user?.name}</span>
          <span className="block text-xs text-muted-foreground">@{user?.username}</span>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuLabel className="text-xs font-normal text-muted-foreground">Tema</DropdownMenuLabel>
        <DropdownMenuRadioGroup value={mounted ? (theme ?? "light") : "light"} onValueChange={setTheme}>
          <DropdownMenuRadioItem value="light">
            <Sun className="size-4" /> Claro
          </DropdownMenuRadioItem>
          <DropdownMenuRadioItem value="dark">
            <Moon className="size-4" /> Oscuro
          </DropdownMenuRadioItem>
          <DropdownMenuRadioItem value="system">
            <Monitor className="size-4" /> Como el sistema
          </DropdownMenuRadioItem>
        </DropdownMenuRadioGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => router.push("/ajustes")}>
          <Settings className="size-4" /> Ajustes
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => void signOut()} className="text-destructive focus:text-destructive">
          <LogOut className="size-4 text-destructive" /> Cerrar sesión
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

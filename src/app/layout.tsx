import type { Metadata, Viewport } from "next";
import { Big_Shoulders, Geist, Geist_Mono } from "next/font/google";

import "@/styles/globals.css";
import { publicEnv } from "@/core/env";
import Providers from "@/providers/Providers";

// El tema (globals.css) usa estas variables en `--font-sans` y `--font-mono`.
const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });
// Cifras resaltadas (utilidad `cifra` en globals.css): Big Shoulders con el eje
// de tamaño óptico; el 900 lo pide la utilidad. Nunca en títulos ni texto corrido.
const display = Big_Shoulders({ variable: "--font-big-shoulders", subsets: ["latin"], weight: "variable", axes: ["opsz"], fallback: ["Impact", "Arial Narrow", "sans-serif"] });

export const metadata: Metadata = {
  title: {
    default: publicEnv.NEXT_PUBLIC_APP_NAME,
    template: `%s · ${publicEnv.NEXT_PUBLIC_APP_NAME}`,
  },
  description: "Tu efectivo y tu débito por separado, en qué gastas cada semana y lo que debes en tarjetas, compartido entre tus dispositivos.",
  // App instalada en iPhone: barra de estado sólida (el contenido no pasa por debajo).
  appleWebApp: { capable: true, title: "Ahorroxa", statusBarStyle: "default" },
};

/**
 * Color de la barra de estado del teléfono = el de la barra superior de la app.
 * Sin esto iOS lo toma de lo que haya detrás (el arcoíris) y se ve difuminado.
 */
export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#0c1c33" },
  ],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="es" suppressHydrationWarning className={`${geistSans.variable} ${geistMono.variable} ${display.variable}`}>
      <body className="font-sans antialiased">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}

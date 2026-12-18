import type { Metadata } from "next";
import "@fontsource-variable/inter";
import "./globals.css";
import { Toaster } from "sonner";
import { env } from "@/lib/env";
import { CookieConsent } from "@/components/CookieConsent";

export const metadata: Metadata = {
  title: "NitroFlow - Optimizador gratuito para Windows 10/11",
  description:
    "Panel de rendimiento, limpieza, ajustes de Windows, modos de rendimiento, centros de memoria, red, hardware, benchmark y latencia, y asistente IA para Windows 10/11. Gratis, con backup y deshacer en cada cambio.",
  metadataBase: new URL(env.appUrl),
  openGraph: {
    title: "NitroFlow",
    description:
      "Controla el rendimiento de Windows: ajustes de Windows, modos de rendimiento, limpieza y centros de diagnóstico. Gratis, con backup y deshacer en cada cambio.",
    type: "website",
    images: [
      {
        url: "/product/dashboard-dark.png",
        width: 1440,
        height: 900,
        alt: "Panel de rendimiento de NitroFlow en tiempo real"
      }
    ]
  },
  twitter: {
    card: "summary_large_image",
    title: "NitroFlow",
    description:
      "Optimizador gratuito para Windows 10/11 con ajustes de Windows, modo Gaming, centros de diagnóstico, backup y deshacer en cada cambio.",
    images: ["/product/dashboard-dark.png"]
  }
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    // Every component is still styled against the dark palette; light tokens ship
    // for the redesign phase but must not become the default yet.
    <html lang="es" className="dark">
      <body>
        {children}
        <CookieConsent />
        <Toaster
          theme="dark"
          position="top-right"
          toastOptions={{
            style: {
              background: "rgb(var(--nf-surface))",
              border: "1px solid rgb(var(--nf-border))",
              color: "rgb(var(--nf-text))"
            }
          }}
        />
      </body>
    </html>
  );
}

import Link from "next/link";
import { LogoMark } from "@/components/Logo";
import { CookiePreferencesButton } from "@/components/CookieConsent";
import { legalConfig, legalLinks } from "@/lib/legal";

export function SiteFooter() {
  return (
    <footer className="border-t border-[var(--color-border)] bg-[var(--color-surface)]/60">
      <div className="mx-auto grid max-w-7xl gap-8 px-4 py-12 sm:px-6 md:grid-cols-5">
        <div className="space-y-3 md:col-span-2">
          <LogoMark />
          <p className="max-w-sm text-sm text-[var(--color-text-muted)]">
            Optimizador inteligente para Windows que combina herramientas profesionales con un
            asistente de IA para que tu PC siempre rinda al maximo.
          </p>
          <p className="text-xs text-[var(--color-text-muted)]">
            {legalConfig.companyName} · {legalConfig.address}
          </p>
          <p className="text-xs text-[var(--color-text-muted)]">
            Contacto:{" "}
            <a href={`mailto:${legalConfig.email}`} className="hover:text-white">
              {legalConfig.email}
            </a>
          </p>
        </div>

        <div>
          <h2 className="text-sm font-semibold text-white">Producto</h2>
          <ul className="mt-3 space-y-2 text-sm text-[var(--color-text-muted)]">
            <li><Link href="/#features" className="hover:text-white">Caracteristicas</Link></li>
            <li><Link href="/#pricing" className="hover:text-white">Precios</Link></li>
            <li><Link href="/#faq" className="hover:text-white">FAQ</Link></li>
          </ul>
        </div>

        <div>
          <h2 className="text-sm font-semibold text-white">Cuenta</h2>
          <ul className="mt-3 space-y-2 text-sm text-[var(--color-text-muted)]">
            <li><Link href="/auth/login" className="hover:text-white">Iniciar sesion</Link></li>
            <li><Link href="/dashboard" className="hover:text-white">Mi panel</Link></li>
            <li><Link href="/support" className="hover:text-white">Soporte</Link></li>
          </ul>
        </div>

        <div>
          <h2 className="text-sm font-semibold text-white">Legal</h2>
          <ul className="mt-3 space-y-2 text-sm text-[var(--color-text-muted)]">
            {legalLinks.map((link) => (
              <li key={link.href}>
                <Link href={link.href} className="hover:text-white">
                  {link.label}
                </Link>
              </li>
            ))}
            <li>
              <CookiePreferencesButton className="text-left hover:text-white" />
            </li>
          </ul>
        </div>
      </div>

      <div className="border-t border-[var(--color-border)]">
        <div className="mx-auto flex max-w-7xl flex-col gap-2 px-4 py-4 text-xs text-[var(--color-text-dim)] sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <span>© {new Date().getFullYear()} {legalConfig.productName}. Todos los derechos reservados.</span>
          <span>
            Servicio sujeto a la legislación española y a la normativa europea de consumo y
            protección de datos.
          </span>
        </div>
      </div>
    </footer>
  );
}

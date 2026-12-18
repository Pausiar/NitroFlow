import Link from "next/link";
import { LogoMark } from "@/components/Logo";
import { CookiePreferencesButton } from "@/components/CookieConsent";
import { legalConfig, legalLinks } from "@/lib/legal";

const focusRing =
  "rounded-fluent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/50";

export function SiteFooter() {
  return (
    <footer className="border-t border-border bg-surface">
      <div className="mx-auto grid max-w-7xl gap-8 px-4 py-12 sm:px-6 md:grid-cols-5">
        <div className="space-y-3 md:col-span-2">
          <LogoMark />
          <p className="max-w-sm text-sm leading-relaxed text-text-muted">
            Optimizador gratuito para Windows 10/11: panel de rendimiento, limpieza, ajustes de
            Windows, modos de rendimiento y centros de diagnóstico, con copia de seguridad y
            deshacer en cada cambio.
          </p>
          <p className="text-xs text-text-muted">
            {legalConfig.companyName} · {legalConfig.address}
          </p>
          <p className="text-xs text-text-muted">
            Contacto:{" "}
            <a href={`mailto:${legalConfig.email}`} className={`hover:text-text ${focusRing}`}>
              {legalConfig.email}
            </a>
          </p>
        </div>

        <div>
          <h2 className="text-sm font-semibold text-text">Producto</h2>
          <ul className="mt-3 space-y-2 text-sm text-text-muted">
            <li><Link href="/#caracteristicas" className={`hover:text-text ${focusRing}`}>Características</Link></li>
            <li><Link href="/#capturas" className={`hover:text-text ${focusRing}`}>Capturas</Link></li>
            <li><Link href="/#gaming" className={`hover:text-text ${focusRing}`}>Modo Gaming</Link></li>
            <li><Link href="/#seguridad" className={`hover:text-text ${focusRing}`}>Seguridad</Link></li>
            <li><Link href="/support" className={`hover:text-text ${focusRing}`}>Consigue el instalador</Link></li>
          </ul>
        </div>

        <div>
          <h2 className="text-sm font-semibold text-text">Cuenta</h2>
          <ul className="mt-3 space-y-2 text-sm text-text-muted">
            <li><Link href="/auth/login" className={`hover:text-text ${focusRing}`}>Iniciar sesión</Link></li>
            <li><Link href="/dashboard" className={`hover:text-text ${focusRing}`}>Mi panel</Link></li>
            <li><Link href="/support" className={`hover:text-text ${focusRing}`}>Soporte</Link></li>
            <li><Link href="/#faq" className={`hover:text-text ${focusRing}`}>FAQ</Link></li>
          </ul>
        </div>

        <div>
          <h2 className="text-sm font-semibold text-text">Legal</h2>
          <ul className="mt-3 space-y-2 text-sm text-text-muted">
            {legalLinks.map((link) => (
              <li key={link.href}>
                <Link href={link.href} className={`hover:text-text ${focusRing}`}>
                  {link.label}
                </Link>
              </li>
            ))}
            <li>
              <CookiePreferencesButton className={`text-left hover:text-text ${focusRing}`} />
            </li>
          </ul>
        </div>
      </div>

      <div className="border-t border-border">
        <div className="mx-auto flex max-w-7xl flex-col gap-2 px-4 py-4 text-xs text-text-muted sm:flex-row sm:items-center sm:justify-between sm:px-6">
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
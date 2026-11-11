import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowUpRight,
  CalendarDays,
  Cookie,
  FileText,
  Mail,
  Scale,
  ShieldCheck
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { buttonClass } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { legalConfig, legalLinks } from "@/lib/legal";

export const metadata: Metadata = {
  title: "Legal — NitroFlow",
  description: "Aviso legal, privacidad, términos de uso y política de cookies de NitroFlow."
};

const docMeta: Record<string, { icon: LucideIcon; summary: string }> = {
  "/legal/aviso-legal": {
    icon: Scale,
    summary:
      "Titular del sitio, propiedad intelectual y responsabilidad sobre el software de optimización."
  },
  "/legal/privacidad": {
    icon: ShieldCheck,
    summary:
      "Qué datos tratamos, con qué finalidad, plazos de conservación y cómo ejercer tus derechos."
  },
  "/legal/terminos": {
    icon: FileText,
    summary:
      "Condiciones de uso gratuito, licencia de la aplicación, cancelación y compras anteriores."
  },
  "/legal/cookies": {
    icon: Cookie,
    summary:
      "Cookies técnicas que utilizamos y cómo gestionarlas o retirar tu consentimiento."
  }
};

export default function LegalIndexPage() {
  return (
    <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6 sm:py-14">
      <header className="max-w-2xl">
        <p className="text-xs font-semibold uppercase tracking-wider text-accent">Legal</p>
        <h1 className="mt-2 text-3xl font-bold tracking-tight text-text sm:text-4xl">
          Documentos legales
        </h1>
        <p className="mt-3 text-[15px] leading-7 text-text-muted">
          Toda la información sobre el titular del servicio, el tratamiento de tus datos, las
          condiciones de uso y el uso de cookies.
        </p>
        <div className="mt-5">
          <Badge tone="neutral">
            <CalendarDays size={12} aria-hidden="true" />
            Última actualización: {legalConfig.updatedAt}
          </Badge>
        </div>
      </header>

      <div className="mt-10 grid gap-3 sm:grid-cols-2">
        {legalLinks.map((link) => {
          const meta = docMeta[link.href];
          const Icon = meta?.icon ?? FileText;
          return (
            <Link
              key={link.href}
              href={link.href}
              className="group rounded-fluent-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/50"
            >
              <Card className="flex h-full flex-col gap-4 transition-colors duration-150 group-hover:border-border-strong">
                <div className="flex items-center justify-between">
                  <span className="flex h-9 w-9 items-center justify-center rounded-fluent bg-accent/10 text-accent">
                    <Icon size={18} aria-hidden="true" />
                  </span>
                  <ArrowUpRight
                    size={16}
                    aria-hidden="true"
                    className="text-text-muted transition-transform duration-150 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-text motion-reduce:transition-none"
                  />
                </div>
                <div>
                  <h2 className="text-sm font-semibold text-text">{link.label}</h2>
                  <p className="mt-1 text-xs leading-relaxed text-text-muted">
                    {meta?.summary}
                  </p>
                </div>
              </Card>
            </Link>
          );
        })}
      </div>

      <Card className="mt-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-fluent bg-accent/10 text-accent">
            <Mail size={18} aria-hidden="true" />
          </span>
          <div>
            <p className="text-sm font-semibold text-text">¿Dudas sobre estos documentos?</p>
            <p className="mt-0.5 text-xs leading-relaxed text-text-muted">
              Escríbenos y te responderemos lo antes posible.
            </p>
          </div>
        </div>
        <a
          href={`mailto:${legalConfig.email}`}
          className={`${buttonClass("secondary", "md")} shrink-0`}
        >
          {legalConfig.email}
        </a>
      </Card>
    </div>
  );
}

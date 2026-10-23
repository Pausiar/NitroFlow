import type { Metadata } from "next";
import Link from "next/link";
import { legalLinks } from "@/lib/legal";

export const metadata: Metadata = {
  title: "Legal — NitroFlow",
  description: "Aviso legal, privacidad, términos de uso y política de cookies de NitroFlow."
};

export default function LegalIndexPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
      <p className="text-xs uppercase tracking-wide text-[var(--color-text-dim)]">Legal</p>
      <h1 className="mt-2 text-3xl font-bold text-white sm:text-4xl">Documentos legales</h1>
      <p className="mt-3 text-sm text-[var(--color-text-muted)]">
        Toda la información sobre el titular del servicio, el tratamiento de tus datos, las
        condiciones de contratación y el uso de cookies.
      </p>

      <div className="mt-8 grid gap-3 sm:grid-cols-2">
        {legalLinks.map((link) => (
          <Link
            key={link.href}
            href={link.href}
            className="rounded-xl border border-[var(--color-border)] bg-[var(--color-card)] p-5 text-sm font-medium text-white transition hover:border-[var(--color-border-strong)]"
          >
            {link.label}
          </Link>
        ))}
      </div>
    </div>
  );
}

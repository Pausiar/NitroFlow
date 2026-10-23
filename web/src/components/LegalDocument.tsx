import Link from "next/link";
import { legalConfig, legalLinks } from "@/lib/legal";

export function LegalDocument({
  title,
  description,
  children
}: {
  title: string;
  description: string;
  children: React.ReactNode;
}) {
  return (
    <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
      <p className="text-xs uppercase tracking-wide text-[var(--color-text-dim)]">Legal</p>
      <h1 className="mt-2 text-3xl font-bold text-white sm:text-4xl">{title}</h1>
      <p className="mt-3 text-sm text-[var(--color-text-muted)]">{description}</p>
      <p className="mt-2 text-xs text-[var(--color-text-dim)]">
        Última actualización: {legalConfig.updatedAt}
      </p>

      <div className="mt-10 space-y-8 text-sm leading-relaxed text-[var(--color-text-muted)]">
        {children}
      </div>

      <nav
        aria-label="Documentos legales"
        className="mt-12 flex flex-wrap gap-x-4 gap-y-2 border-t border-[var(--color-border)] pt-6 text-xs text-[var(--color-text-muted)]"
      >
        {legalLinks.map((link) => (
          <Link key={link.href} href={link.href} className="hover:text-white">
            {link.label}
          </Link>
        ))}
      </nav>
    </div>
  );
}

export function LegalSection({
  title,
  children
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="space-y-2">
      <h2 className="text-lg font-semibold text-white">{title}</h2>
      {children}
    </section>
  );
}

export function LegalList({ items }: { items: React.ReactNode[] }) {
  return (
    <ul className="list-disc space-y-1.5 pl-5">
      {items.map((item, index) => (
        <li key={index}>{item}</li>
      ))}
    </ul>
  );
}

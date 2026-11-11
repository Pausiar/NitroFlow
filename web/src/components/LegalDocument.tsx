"use client";

import {
  Children,
  cloneElement,
  isValidElement,
  useEffect,
  useMemo,
  useState
} from "react";
import type { MouseEvent, ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ArrowLeft,
  ArrowUp,
  ArrowUpRight,
  CalendarDays,
  Check,
  ChevronDown,
  List
} from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { legalConfig, legalLinks } from "@/lib/legal";

type TocEntry = { id: string; title: string };

/** Stable anchor slug derived from the section title ("1. Datos..." -> "1-datos..."). */
function sectionId(title: string, index: number) {
  const slug = title
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return slug.length > 0 ? slug : `seccion-${index + 1}`;
}

const NUMBERED_TITLE = /^(\d+)\.\s+(.*)$/;

const FOCUS_RING =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/50";

function TocLink({
  entry,
  active,
  variant,
  onSelect
}: {
  entry: TocEntry;
  active: boolean;
  variant: "sidebar" | "inline";
  onSelect: (event: MouseEvent<HTMLAnchorElement>, id: string) => void;
}) {
  const match = NUMBERED_TITLE.exec(entry.title);
  const base =
    variant === "sidebar"
      ? `-ml-px flex items-baseline gap-2 rounded-r-fluent border-l-2 py-1.5 pl-3 text-[13px] leading-snug transition-colors duration-150 ${FOCUS_RING} ${
          active
            ? "border-accent font-medium text-text"
            : "border-transparent text-text-muted hover:border-border-strong hover:text-text"
        }`
      : `flex items-baseline gap-2 rounded-fluent px-2 py-1.5 text-[13px] leading-snug transition-colors duration-150 ${FOCUS_RING} ${
          active
            ? "bg-accent/10 font-medium text-accent"
            : "text-text-muted hover:bg-surface-2 hover:text-text"
        }`;
  return (
    <a
      href={`#${entry.id}`}
      aria-current={active ? "location" : undefined}
      onClick={(event) => onSelect(event, entry.id)}
      className={base}
    >
      {match ? (
        <>
          <span className={`shrink-0 tabular-nums ${active ? "text-accent" : ""}`}>
            {match[1]}.
          </span>{" "}
          <span>{match[2]}</span>
        </>
      ) : (
        entry.title
      )}
    </a>
  );
}

function TableOfContents({ sections }: { sections: TocEntry[] }) {
  const [active, setActive] = useState<string | null>(sections[0]?.id ?? null);

  useEffect(() => {
    if (sections.length === 0) return;
    let frame = 0;
    const update = () => {
      frame = 0;
      const offset = 120;
      let current = sections[0].id;
      for (const section of sections) {
        const element = document.getElementById(section.id);
        if (element && element.getBoundingClientRect().top <= offset) {
          current = section.id;
        }
      }
      const atBottom =
        window.innerHeight + window.scrollY >=
        document.documentElement.scrollHeight - 2;
      if (atBottom) current = sections[sections.length - 1].id;
      setActive(current);
    };
    const onScroll = () => {
      if (!frame) frame = window.requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, [sections]);

  if (sections.length === 0) return null;

  const onSelect = (event: MouseEvent<HTMLAnchorElement>, id: string) => {
    setActive(id);
    // Collapse the mobile disclosure after jumping to a section.
    event.currentTarget.closest("details")?.removeAttribute("open");
  };

  return (
    <>
      <details className="group mb-8 rounded-fluent-lg border border-border bg-surface lg:hidden">
        <summary
          className={`flex cursor-pointer list-none items-center justify-between gap-2 rounded-fluent-lg px-4 py-3 text-sm font-medium text-text [&::-webkit-details-marker]:hidden ${FOCUS_RING}`}
        >
          <span className="flex items-center gap-2">
            <List size={15} className="text-text-muted" aria-hidden="true" />
            En esta página
          </span>
          <ChevronDown
            size={16}
            className="text-text-muted transition-transform duration-150 group-open:rotate-180"
            aria-hidden="true"
          />
        </summary>
        <nav
          aria-label="Tabla de contenidos"
          className="border-t border-border px-2 py-2"
        >
          <ol className="space-y-0.5">
            {sections.map((entry) => (
              <li key={entry.id}>
                <TocLink
                  entry={entry}
                  active={active === entry.id}
                  variant="inline"
                  onSelect={onSelect}
                />
              </li>
            ))}
          </ol>
        </nav>
      </details>

      <nav
        aria-label="Tabla de contenidos"
        className="sticky top-24 hidden max-h-[calc(100vh-8rem)] self-start overflow-y-auto pr-2 [scrollbar-width:thin] lg:block"
      >
        <p className="text-xs font-semibold uppercase tracking-wider text-text-muted">
          En esta página
        </p>
        <ol className="mt-3 space-y-0.5 border-l border-border">
          {sections.map((entry) => (
            <li key={entry.id}>
              <TocLink
                entry={entry}
                active={active === entry.id}
                variant="sidebar"
                onSelect={onSelect}
              />
            </li>
          ))}
        </ol>
      </nav>
    </>
  );
}

export function LegalDocument({
  title,
  description,
  children
}: {
  title: string;
  description: string;
  children: ReactNode;
}) {
  const pathname = usePathname();

  const { sections, content } = useMemo(() => {
    const found: TocEntry[] = [];
    const items = Children.toArray(children).map((child) => {
      // Type identity does not survive the RSC boundary: server-rendered children
      // arrive as client references, so match on the section's own props instead.
      if (isValidElement<{ title?: string; id?: string }>(child) && typeof child.props.title === "string") {
        const title = child.props.title;
        const id = sectionId(title, found.length);
        found.push({ id, title });
        return cloneElement(child, { id });
      }
      return child;
    });
    return { sections: found, content: items };
  }, [children]);

  const scrollToTop = () => {
    const reduceMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;
    window.scrollTo({ top: 0, behavior: reduceMotion ? "auto" : "smooth" });
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 sm:py-14">
      <div className="lg:grid lg:grid-cols-[15rem_minmax(0,1fr)] lg:gap-12">
        <TableOfContents sections={sections} />

        <article className="mx-auto w-full max-w-3xl lg:mx-0">
          <header>
            <Link
              href="/legal"
              className={`inline-flex items-center gap-1.5 rounded-fluent text-xs font-medium text-text-muted transition-colors duration-150 hover:text-text ${FOCUS_RING}`}
            >
              <ArrowLeft size={14} aria-hidden="true" />
              Documentos legales
            </Link>
            <h1 className="mt-4 text-3xl font-bold tracking-tight text-text sm:text-4xl">
              {title}
            </h1>
            <p className="mt-3 text-[15px] leading-7 text-text-muted">
              {description}
            </p>
            <div className="mt-5">
              <Badge tone="neutral">
                <CalendarDays size={12} aria-hidden="true" />
                Última actualización: {legalConfig.updatedAt}
              </Badge>
            </div>
          </header>

          <div className="mt-10 divide-y divide-border text-[15px] leading-7 text-text-muted">
            {content}
          </div>

          <footer className="mt-12 border-t border-border pt-8">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs font-semibold uppercase tracking-wider text-text-muted">
                Documentos legales
              </p>
              <button
                type="button"
                onClick={scrollToTop}
                className={`inline-flex items-center gap-1.5 rounded-fluent px-2 py-1 text-xs font-medium text-text-muted transition-colors duration-150 hover:bg-surface-2 hover:text-text ${FOCUS_RING}`}
              >
                <ArrowUp size={13} aria-hidden="true" />
                Volver arriba
              </button>
            </div>
            <nav
              aria-label="Documentos legales"
              className="mt-4 grid gap-2 sm:grid-cols-2"
            >
              {legalLinks.map((link) => {
                const current = pathname === link.href;
                return (
                  <Link
                    key={link.href}
                    href={link.href}
                    aria-current={current ? "page" : undefined}
                    className={`flex items-center justify-between gap-2 rounded-fluent border px-4 py-3 text-sm transition-colors duration-150 ${FOCUS_RING} ${
                      current
                        ? "border-accent/40 bg-accent/10 font-medium text-accent"
                        : "border-border bg-surface text-text-muted hover:border-border-strong hover:text-text"
                    }`}
                  >
                    {link.label}
                    {current ? (
                      <Check size={15} aria-hidden="true" />
                    ) : (
                      <ArrowUpRight size={15} className="opacity-60" aria-hidden="true" />
                    )}
                  </Link>
                );
              })}
            </nav>
          </footer>
        </article>
      </div>
    </div>
  );
}

export function LegalSection({
  title,
  children,
  id
}: {
  title: string;
  children: ReactNode;
  /** Injected by LegalDocument to wire up the table of contents. */
  id?: string;
}) {
  const match = NUMBERED_TITLE.exec(title);
  return (
    <section id={id} className="scroll-mt-24 space-y-3 py-8 first:pt-0 last:pb-0">
      <h2 className="text-lg font-semibold tracking-tight text-text">
        {match ? (
          <>
            <span className="mr-1 tabular-nums text-accent">{match[1]}.</span>{" "}
            {match[2]}
          </>
        ) : (
          title
        )}
      </h2>
      {children}
    </section>
  );
}

export function LegalList({ items }: { items: ReactNode[] }) {
  return (
    <ul className="list-disc space-y-2 pl-5 marker:text-accent/70">
      {items.map((item, index) => (
        <li key={index} className="pl-1">
          {item}
        </li>
      ))}
    </ul>
  );
}

/** Consistent link styling for legal copy (internal, external and mailto). */
export function LegalLink({
  href,
  children
}: {
  href: string;
  children: ReactNode;
}) {
  const className = `rounded-sm font-medium text-accent underline decoration-accent/40 underline-offset-2 transition-colors duration-150 hover:decoration-accent ${FOCUS_RING}`;
  if (href.startsWith("http")) {
    return (
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        className={className}
      >
        {children}
      </a>
    );
  }
  if (href.startsWith("mailto:")) {
    return (
      <a href={href} className={className}>
        {children}
      </a>
    );
  }
  return (
    <Link href={href} className={className}>
      {children}
    </Link>
  );
}

"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Menu, X, LogOut, LayoutDashboard, ArrowRight } from "lucide-react";
import { LogoMark } from "@/components/Logo";
import { IconButton, buttonClass } from "@/components/ui/Button";
import { createClient } from "@/lib/supabase-client";

type SessionUser = {
  email: string | null;
  avatar: string | null;
  name: string | null;
};

const SECTION_IDS = ["caracteristicas", "capturas", "gaming", "seguridad", "faq"];

const links: Array<{ href: string; label: string; section: string | null }> = [
  { href: "/#caracteristicas", label: "Características", section: "caracteristicas" },
  { href: "/#capturas", label: "Capturas", section: "capturas" },
  { href: "/#gaming", label: "Gaming", section: "gaming" },
  { href: "/#seguridad", label: "Seguridad", section: "seguridad" },
  { href: "/#faq", label: "FAQ", section: "faq" },
  { href: "/support", label: "Soporte", section: null }
];

const focusRing =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/50";

export function SiteHeader() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [user, setUser] = useState<SessionUser | null>(null);
  const [scrolled, setScrolled] = useState(false);
  const [active, setActive] = useState<string | null>(null);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // Highlight the section currently in the middle of the viewport (landing only).
  useEffect(() => {
    if (pathname !== "/") {
      setActive(null);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) setActive(entry.target.id);
        }
      },
      { rootMargin: "-40% 0px -55% 0px" }
    );
    for (const id of SECTION_IDS) {
      const el = document.getElementById(id);
      if (el) observer.observe(el);
    }
    return () => observer.disconnect();
  }, [pathname]);

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  useEffect(() => {
    let mounted = true;
    try {
      const supabase = createClient();
      supabase.auth.getUser().then(({ data }) => {
        if (!mounted) return;
        if (data.user) {
          setUser({
            email: data.user.email ?? null,
            avatar: (data.user.user_metadata?.avatar_url as string) ?? null,
            name:
              (data.user.user_metadata?.full_name as string) ??
              (data.user.user_metadata?.name as string) ??
              null
          });
        }
      });
      const { data: sub } = supabase.auth.onAuthStateChange((_e, session) => {
        if (!mounted) return;
        if (session?.user) {
          setUser({
            email: session.user.email ?? null,
            avatar: (session.user.user_metadata?.avatar_url as string) ?? null,
            name:
              (session.user.user_metadata?.full_name as string) ??
              (session.user.user_metadata?.name as string) ??
              null
          });
        } else {
          setUser(null);
        }
      });
      return () => {
        mounted = false;
        sub.subscription.unsubscribe();
      };
    } catch {
      return () => {
        mounted = false;
      };
    }
  }, []);

  const signOut = async () => {
    try {
      const supabase = createClient();
      await supabase.auth.signOut();
      window.location.href = "/";
    } catch {
      window.location.href = "/";
    }
  };

  const navLinkClass = (section: string | null) =>
    `rounded-fluent px-3 py-2 text-sm transition-colors duration-150 ${focusRing} ${
      section !== null && active === section
        ? "bg-surface-2 text-text"
        : "text-text-muted hover:bg-surface-2/60 hover:text-text"
    }`;

  return (
    <header
      className={`sticky top-0 z-40 border-b transition-[background-color,border-color,box-shadow] duration-150 ${
        scrolled ? "border-border bg-surface shadow-fluent" : "border-transparent bg-bg"
      }`}
    >
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6">
        <Link
          href="/"
          aria-label="NitroFlow, ir al inicio"
          className={`rounded-fluent ${focusRing}`}
        >
          <LogoMark />
        </Link>

        <nav aria-label="Secciones" className="hidden items-center gap-0.5 lg:flex">
          {links.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              aria-current={link.section !== null && active === link.section ? "true" : undefined}
              className={navLinkClass(link.section)}
            >
              {link.label}
            </Link>
          ))}
        </nav>

        <div className="hidden items-center gap-2 md:flex">
          {user ? (
            <>
              <Link href="/dashboard" className={buttonClass("secondary", "md")}>
                <LayoutDashboard size={16} />
                Mi panel
              </Link>
              <IconButton label="Cerrar sesión" onClick={signOut}>
                <LogOut size={16} />
              </IconButton>
              {user.avatar ? (
                <img
                  src={user.avatar}
                  alt={user.name ?? "Avatar de usuario"}
                  className="h-8 w-8 rounded-full border border-border"
                />
              ) : null}
            </>
          ) : (
            <>
              <Link
                href="/auth/login"
                className={`rounded-fluent px-3 py-2 text-sm text-text-muted transition-colors duration-150 hover:text-text ${focusRing}`}
              >
                Iniciar sesión
              </Link>
              <Link href="/auth/login" className={buttonClass("primary", "md")}>
                Crear cuenta
                <ArrowRight size={16} />
              </Link>
            </>
          )}
        </div>

        <div className="flex items-center gap-2 md:hidden">
          {user ? (
            <Link href="/dashboard" className={buttonClass("secondary", "sm")}>
              Mi panel
            </Link>
          ) : (
            <Link href="/auth/login" className={buttonClass("primary", "sm")}>
              Crear cuenta
            </Link>
          )}
        </div>

        <IconButton
          label={open ? "Cerrar menú" : "Abrir menú"}
          aria-expanded={open}
          aria-controls="mobile-nav"
          onClick={() => setOpen((v) => !v)}
          className="border border-border bg-surface lg:hidden"
        >
          {open ? <X size={18} /> : <Menu size={18} />}
        </IconButton>
      </div>

      {open ? (
        <div
          id="mobile-nav"
          className="border-t border-border bg-surface px-4 py-3 lg:hidden"
        >
          <nav aria-label="Secciones (móvil)" className="flex flex-col gap-1">
            {links.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                onClick={() => setOpen(false)}
                className={navLinkClass(link.section)}
              >
                {link.label}
              </Link>
            ))}
          </nav>
          <div className="mt-2 flex flex-col gap-2 border-t border-border pt-3">
            {user ? (
              <>
                <Link
                  href="/dashboard"
                  onClick={() => setOpen(false)}
                  className={`${buttonClass("secondary", "md")} w-full`}
                >
                  <LayoutDashboard size={16} />
                  Mi panel
                </Link>
                <button
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    void signOut();
                  }}
                  className={`${buttonClass("ghost", "md")} w-full`}
                >
                  <LogOut size={16} />
                  Cerrar sesión
                </button>
              </>
            ) : (
              <>
                <Link
                  href="/auth/login"
                  onClick={() => setOpen(false)}
                  className={`${buttonClass("secondary", "md")} w-full`}
                >
                  Iniciar sesión
                </Link>
                <Link
                  href="/auth/login"
                  onClick={() => setOpen(false)}
                  className={`${buttonClass("primary", "md")} w-full`}
                >
                  Crear cuenta
                  <ArrowRight size={16} />
                </Link>
              </>
            )}
          </div>
        </div>
      ) : null}
    </header>
  );
}
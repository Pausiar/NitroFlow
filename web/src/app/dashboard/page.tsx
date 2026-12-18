import { redirect } from "next/navigation";
import Link from "next/link";
import {
  ArrowUpRight,
  Bot,
  CalendarDays,
  CheckCircle2,
  ChevronRight,
  CircleDot,
  Clock,
  Cpu,
  Gauge,
  HelpCircle,
  Inbox,
  KeyRound,
  LifeBuoy,
  LogOut,
  MemoryStick,
  MessageSquare,
  MonitorSmartphone,
  Network,
  Rocket,
  ShieldCheck,
  SlidersHorizontal,
  Trash2
} from "lucide-react";
import type { User } from "@supabase/supabase-js";
import { createClient as createServerSupabase } from "@/lib/supabase-server";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { Badge } from "@/components/ui/Badge";
import { Button, buttonClass } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import type { Profile } from "@/lib/types";

export const dynamic = "force-dynamic";

type RecentTicket = {
  id: string;
  subject: string;
  status: "open" | "answered" | "closed";
  created_at: string;
};

const ticketStatus: Record<
  RecentTicket["status"],
  { label: string; tone: "accent" | "success" | "neutral" }
> = {
  open: { label: "Abierto", tone: "accent" },
  answered: { label: "Respondido", tone: "success" },
  closed: { label: "Cerrado", tone: "neutral" }
};

const desktopTools = [
  {
    icon: Gauge,
    name: "Panel y optimización",
    detail: "Métricas en vivo, tres modos de rendimiento y optimización automática."
  },
  {
    icon: Trash2,
    name: "Limpieza y registro",
    detail: "8 categorías de limpieza y entradas huérfanas con copia .reg automática."
  },
  {
    icon: Cpu,
    name: "Procesos y servicios",
    detail: "CPU y RAM en vivo, vista avanzada y procesos críticos protegidos."
  },
  {
    icon: Rocket,
    name: "Gestor de inicio",
    detail: "HKCU, HKLM y carpeta Startup con impacto Alto/Medio/Bajo."
  },
  {
    icon: SlidersHorizontal,
    name: "Ajustes de Windows",
    detail: "22 ajustes de servicios y registro con estado activado/desactivado, riesgo y deshacer."
  },
  {
    icon: MemoryStick,
    name: "Centros de diagnóstico",
    detail: "Memoria standby, red y latencia, hardware, benchmark y procesos avanzados."
  },
  {
    icon: Network,
    name: "Modo Gaming",
    detail: "Ajustes reales de red, energía y scheduling, y procesos de fondo para cerrar."
  },
  {
    icon: Bot,
    name: "Asistente con IA",
    detail: "Responde con el contexto de tu equipo y nunca actúa sin confirmación."
  }
];

const dateFormatter = new Intl.DateTimeFormat("es-ES", {
  day: "numeric",
  month: "short",
  year: "numeric"
});

const formatDate = (value?: string | null) => {
  if (!value) return "Sin datos";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Sin datos" : dateFormatter.format(date);
};

const rowFocus =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/50";

async function signOutAction() {
  "use server";
  const supabase = await createServerSupabase();
  await supabase.auth.signOut();
  redirect("/");
}

export default async function DashboardPage() {
  let user: User | null = null;
  let profile: Pick<Profile, "role"> | null = null;
  let recentTickets: RecentTicket[] = [];
  let loadFailed = false;

  try {
    const supabase = await createServerSupabase();
    const { data } = await supabase.auth.getUser();
    user = data.user;

    if (user) {
      const { data: prof } = await supabase
        .from("profiles")
        .select("*")
        .eq("id", user.id)
        .maybeSingle();
      profile = prof;

      const { data: tix } = await supabase
        .from("tickets")
        .select("id, subject, status, created_at")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false })
        .limit(5);
      recentTickets = tix ?? [];
    }
  } catch {
    // Solo fallos de configuracion/red. El redirect de sesion se resuelve fuera del
    // try: dentro, Next lo tragaba como un error y mostraba "Configuracion pendiente".
    loadFailed = true;
  }

  if (loadFailed) {
    return (
      <>
        <SiteHeader />
        <main className="mx-auto max-w-3xl px-4 py-16 sm:px-6">
          <Card>
            <h1 className="text-lg font-semibold tracking-tight text-text">
              Configuración pendiente
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-text-muted">
              Falta configurar Supabase. Ajusta las variables de entorno y vuelve a esta
              página.
            </p>
            <div className="mt-4">
              <Link href="/auth/login" className={buttonClass("secondary", "sm")}>
                Volver al inicio de sesión
              </Link>
            </div>
          </Card>
        </main>
        <SiteFooter />
      </>
    );
  }

  if (!user) redirect("/auth/login?next=/dashboard");

  const isAdmin = profile?.role === "admin";
  const name =
    user.user_metadata?.full_name ||
    user.user_metadata?.name ||
    user.email?.split("@")[0] ||
    "usuario";
  const avatar = user.user_metadata?.avatar_url;
  const email = user.email ?? null;
  const rawProvider = user.app_metadata?.provider;
  const provider =
    typeof rawProvider === "string" && rawProvider.length > 0 ? rawProvider : "google";
  const providerLabel =
    provider === "google"
      ? "Google"
      : `${provider.charAt(0).toUpperCase()}${provider.slice(1)}`;
  const openCount = recentTickets.filter((ticket) => ticket.status === "open").length;
  const answeredCount = recentTickets.filter((ticket) => ticket.status === "answered").length;

  const metrics = [
    {
      icon: MessageSquare,
      label: "Tickets recientes",
      value: String(recentTickets.length),
      hint: "Consultas enviadas"
    },
    {
      icon: CircleDot,
      label: "Abiertos",
      value: String(openCount),
      hint: "Pendientes de respuesta"
    },
    {
      icon: CheckCircle2,
      label: "Respondidos",
      value: String(answeredCount),
      hint: "Con respuesta recibida"
    },
    {
      icon: ShieldCheck,
      label: "Acceso",
      value: "Completo",
      hint: "Sin planes ni pagos"
    }
  ];

  const shortcuts = [
    {
      href: "/support",
      icon: LifeBuoy,
      label: "Abrir soporte",
      detail: "Tickets y respuestas de NitroBot"
    },
    {
      href: "/support",
      icon: MonitorSmartphone,
      label: "Conseguir NitroFlow Desktop",
      detail: "Pide el instalador para Windows 10/11"
    },
    {
      href: "/#faq",
      icon: HelpCircle,
      label: "Preguntas frecuentes",
      detail: "Registro, seguridad y asistente IA"
    },
    ...(isAdmin
      ? [
          {
            href: "/admin",
            icon: ShieldCheck,
            label: "Panel de administración",
            detail: "Tickets, alertas y equipo"
          }
        ]
      : [])
  ];

  return (
    <>
      <SiteHeader />
      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
        <div className="flex flex-col gap-4 border-b border-border pb-6 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 items-center gap-3.5">
            {avatar ? (
              <img
                src={avatar}
                alt=""
                className="h-11 w-11 shrink-0 rounded-full border border-border object-cover"
              />
            ) : (
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full border border-border bg-surface-2 text-sm font-semibold text-text">
                {name[0]?.toUpperCase()}
              </span>
            )}
            <div className="min-w-0">
              <p className="text-xs font-medium uppercase tracking-wider text-text-muted">
                Panel de cuenta
              </p>
              <h1 className="truncate text-xl font-semibold tracking-tight text-text">{name}</h1>
              <p className="truncate text-sm text-text-muted" title={email ?? undefined}>
                {email ?? `Sesión iniciada con ${providerLabel}`}
              </p>
            </div>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            {isAdmin ? (
              <Link href="/admin" className={buttonClass("secondary", "sm")}>
                <ShieldCheck size={14} aria-hidden="true" />
                Administración
              </Link>
            ) : null}
            <Link href="/support" className={buttonClass("primary", "sm")}>
              <LifeBuoy size={14} aria-hidden="true" />
              Abrir soporte
            </Link>
          </div>
        </div>

        <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {metrics.map(({ icon: Icon, label, value, hint }) => (
            <Card flush className="p-4" key={label}>
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-medium uppercase tracking-wide text-text-muted">
                  {label}
                </p>
                <Icon size={14} className="shrink-0 text-text-muted" aria-hidden="true" />
              </div>
              <p className="mt-2 text-2xl font-semibold tracking-tight tabular-nums text-text">
                {value}
              </p>
              <p className="mt-0.5 text-xs text-text-muted">{hint}</p>
            </Card>
          ))}
        </div>

        <div className="mt-4 grid items-start gap-4 lg:grid-cols-3">
          <div className="space-y-4 lg:col-span-2">
            <section aria-labelledby="tickets-title">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2
                    id="tickets-title"
                    className="flex items-center gap-2 text-sm font-semibold text-text"
                  >
                    <LifeBuoy size={15} className="text-accent" aria-hidden="true" />
                    Tickets recientes
                  </h2>
                  <p className="mt-0.5 text-xs text-text-muted">
                    Los 5 más recientes de tu cuenta.
                  </p>
                </div>
                <Link href="/support" className={buttonClass("ghost", "sm")}>
                  Ver todos
                  <ArrowUpRight size={14} aria-hidden="true" />
                </Link>
              </div>

              <div className="mt-3">
                {recentTickets.length === 0 ? (
                  <EmptyState
                    icon={Inbox}
                    title="Aún no tienes tickets"
                    description="Abre tu primera consulta y NitroBot te respondera en segundos. Los casos complejos los revisa una persona."
                    action={
                      <Link href="/support" className={buttonClass("primary", "sm")}>
                        <MessageSquare size={14} aria-hidden="true" />
                        Crear ticket
                      </Link>
                    }
                  />
                ) : (
                  <Card flush className="overflow-hidden">
                    <ul className="divide-y divide-border">
                      {recentTickets.map((ticket) => {
                        const status = ticketStatus[ticket.status] ?? ticketStatus.closed;
                        return (
                          <li key={ticket.id}>
                            <Link
                              href="/support"
                              className={`flex items-center gap-3 px-5 py-3 transition-colors duration-150 hover:bg-surface-2 ${rowFocus}`}
                            >
                              <span className="grid h-8 w-8 shrink-0 place-items-center rounded-fluent bg-accent/10 text-accent">
                                <MessageSquare size={15} aria-hidden="true" />
                              </span>
                              <span className="min-w-0 flex-1">
                                <span className="block truncate text-sm font-medium text-text">
                                  {ticket.subject}
                                </span>
                                <span className="mt-0.5 block text-xs text-text-muted">
                                  {formatDate(ticket.created_at)}
                                </span>
                              </span>
                              <Badge tone={status.tone}>{status.label}</Badge>
                              <ChevronRight
                                size={16}
                                className="shrink-0 text-text-muted"
                                aria-hidden="true"
                              />
                            </Link>
                          </li>
                        );
                      })}
                    </ul>
                  </Card>
                )}
              </div>
            </section>

            <Card>
              <h2 className="flex items-center gap-2 text-sm font-semibold text-text">
                <ShieldCheck size={15} className="text-success" aria-hidden="true" />
                Todas las funciones incluidas
              </h2>
              <p className="mt-1.5 text-xs leading-relaxed text-text-muted">
                NitroFlow es gratis: panel de rendimiento, limpieza, optimizador de registro,
                gestor de inicio, ajustes de Windows, centros de diagnóstico y asistente con IA,
                sin planes ni pagos.
              </p>
              <ul className="mt-4 grid gap-2.5 sm:grid-cols-2">
                {desktopTools.map(({ icon: Icon, name: toolName, detail }) => (
                  <li
                    key={toolName}
                    className="flex items-start gap-2.5 rounded-fluent border border-border bg-surface-2 p-3"
                  >
                    <span className="grid h-7 w-7 shrink-0 place-items-center rounded-fluent bg-accent/10 text-accent">
                      <Icon size={14} aria-hidden="true" />
                    </span>
                    <span className="min-w-0">
                      <span className="block text-sm font-medium text-text">{toolName}</span>
                      <span className="mt-0.5 block text-xs leading-relaxed text-text-muted">
                        {detail}
                      </span>
                    </span>
                  </li>
                ))}
              </ul>
              <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-border pt-4">
                <Link href="/support" className={buttonClass("secondary", "sm")}>
                  <LifeBuoy size={14} aria-hidden="true" />
                  Necesito ayuda
                </Link>
                <Link href="/#features" className={buttonClass("ghost", "sm")}>
                  Ver caracteristicas
                  <ArrowUpRight size={14} aria-hidden="true" />
                </Link>
              </div>
            </Card>
          </div>

          <div className="space-y-4">
            <Card>
              <h2 className="text-sm font-semibold text-text">Cuenta</h2>
              <dl className="mt-3 space-y-2.5 text-sm">
                <div className="flex items-center justify-between gap-3">
                  <dt className="flex items-center gap-2 text-text-muted">
                    <KeyRound size={14} aria-hidden="true" />
                    Acceso
                  </dt>
                  <dd className="text-text">{providerLabel}</dd>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <dt className="flex items-center gap-2 text-text-muted">
                    <ShieldCheck size={14} aria-hidden="true" />
                    Rol
                  </dt>
                  <dd>
                    <Badge tone={isAdmin ? "warning" : "neutral"}>
                      {isAdmin ? "Administrador" : "Usuario"}
                    </Badge>
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <dt className="flex items-center gap-2 text-text-muted">
                    <CalendarDays size={14} aria-hidden="true" />
                    Alta
                  </dt>
                  <dd className="text-text">{formatDate(user.created_at)}</dd>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <dt className="flex items-center gap-2 text-text-muted">
                    <Clock size={14} aria-hidden="true" />
                    Último acceso
                  </dt>
                  <dd className="text-text">{formatDate(user.last_sign_in_at)}</dd>
                </div>
              </dl>
              <form action={signOutAction} className="mt-4 border-t border-border pt-4">
                <Button type="submit" variant="secondary" size="sm" className="w-full">
                  <LogOut size={14} aria-hidden="true" />
                  Cerrar sesión
                </Button>
              </form>
            </Card>

            <Card flush className="overflow-hidden">
              <div className="border-b border-border p-5">
                <h2 className="text-sm font-semibold text-text">Atajos</h2>
                <p className="mt-0.5 text-xs text-text-muted">
                  Lo que más se usa desde el panel.
                </p>
              </div>
              <ul className="divide-y divide-border">
                {shortcuts.map(({ href, icon: Icon, label, detail }) => (
                  <li key={label}>
                    <Link
                      href={href}
                      className={`flex items-center gap-3 px-5 py-3 transition-colors duration-150 hover:bg-surface-2 ${rowFocus}`}
                    >
                      <span className="grid h-8 w-8 shrink-0 place-items-center rounded-fluent bg-surface-2 text-text-muted">
                        <Icon size={15} aria-hidden="true" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium text-text">
                          {label}
                        </span>
                        <span className="mt-0.5 block text-xs leading-relaxed text-text-muted">
                          {detail}
                        </span>
                      </span>
                      <ChevronRight
                        size={16}
                        className="shrink-0 text-text-muted"
                        aria-hidden="true"
                      />
                    </Link>
                  </li>
                ))}
              </ul>
            </Card>
          </div>
        </div>
      </main>
      <SiteFooter />
    </>
  );
}

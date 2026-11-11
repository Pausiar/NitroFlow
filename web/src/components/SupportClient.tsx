"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import {
  AlertTriangle,
  Bot,
  CheckCircle2,
  Headset,
  Inbox,
  LifeBuoy,
  Loader2,
  Lock,
  LogIn,
  MessageSquare,
  Plus,
  RefreshCw,
  Search,
  Send,
  User
} from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Button, IconButton, buttonClass } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { Field, inputClass } from "@/components/ui/Field";

type Ticket = {
  id: string;
  subject: string;
  status: "open" | "closed" | "answered";
  ai_enabled: boolean;
  claimed_by: string | null;
  created_at: string;
};

type TicketMessage = {
  id: string;
  sender: "user" | "ai" | "admin";
  sender_user_id: string | null;
  body: string;
  created_at: string;
};

type StatusFilter = "all" | Ticket["status"];

const STATUS_META: Record<
  Ticket["status"],
  { label: string; tone: "accent" | "success" | "neutral" }
> = {
  open: { label: "Abierto", tone: "accent" },
  answered: { label: "Respondido", tone: "success" },
  closed: { label: "Cerrado", tone: "neutral" }
};

const SENDER_META = {
  ai: {
    label: "NitroBot",
    Icon: Bot,
    chip: "bg-accent/10 text-accent",
    bubble: "border-accent/30 bg-accent/10"
  },
  admin: {
    label: "Soporte técnico",
    Icon: Headset,
    chip: "bg-success/10 text-success",
    bubble: "border-success/30 bg-success/10"
  },
  user: {
    label: "Tú",
    Icon: User,
    chip: "bg-surface-2 text-text-muted",
    bubble: "border-border bg-surface-2"
  }
} as const;

const FILTERS: { id: StatusFilter; label: string }[] = [
  { id: "all", label: "Todos" },
  { id: "open", label: "Abiertos" },
  { id: "answered", label: "Respondidos" },
  { id: "closed", label: "Cerrados" }
];

/** Inner scroll regions get a scrollbar drawn with the palette's own colors. */
const SCROLL_AREA =
  "overflow-y-auto [scrollbar-width:thin] [scrollbar-color:rgb(var(--nf-text-muted)/0.45)_transparent]";

const SEARCH_CLASS =
  "h-9 w-full rounded-fluent border border-border bg-surface pl-9 pr-3 text-sm text-text placeholder:text-text-muted transition-colors duration-150 focus:border-accent focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/25";

const FOCUS_RING = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/50";

const dateFormatter = new Intl.DateTimeFormat("es-ES", {
  day: "2-digit",
  month: "short",
  hour: "2-digit",
  minute: "2-digit"
});

const relativeFormatter = new Intl.RelativeTimeFormat("es-ES", { numeric: "auto" });

const formatDate = (value: string) => {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Fecha desconocida" : dateFormatter.format(date);
};

const formatRelative = (value: string) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const minutes = Math.round((date.getTime() - Date.now()) / 60000);
  if (Math.abs(minutes) < 1) return "hace un momento";
  if (Math.abs(minutes) < 60) return relativeFormatter.format(minutes, "minute");
  const hours = Math.round(minutes / 60);
  if (Math.abs(hours) < 24) return relativeFormatter.format(hours, "hour");
  return relativeFormatter.format(Math.round(hours / 24), "day");
};

function ThreadSkeleton() {
  return (
    <div className="space-y-3" aria-hidden="true">
      {[0, 1, 2].map((row) => (
        <div key={row} className="flex gap-3">
          <div className="shimmer h-9 w-9 shrink-0 rounded-full bg-surface-2" />
          <div className="flex-1 space-y-2 rounded-fluent border border-border bg-surface-2 p-4">
            <div className="shimmer h-2.5 w-24 rounded bg-border" />
            <div className="shimmer h-2.5 w-full rounded bg-border" />
            <div className="shimmer h-2.5 w-2/3 rounded bg-border" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function SupportClient() {
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [messagesByTicket, setMessagesByTicket] = useState<Record<string, TicketMessage[]>>({});
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [replyMessage, setReplyMessage] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [composing, setComposing] = useState(false);
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [loadError, setLoadError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [query, setQuery] = useState("");
  const [sendingReply, setSendingReply] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [formErrors, setFormErrors] = useState<{ subject?: string; message?: string }>({});

  const threadRef = useRef<HTMLDivElement | null>(null);
  const replyRef = useRef<HTMLTextAreaElement | null>(null);
  const messageCountRef = useRef(0);

  const refresh = useCallback(async (options?: { silent?: boolean }) => {
    const silent = options?.silent ?? false;
    try {
      const res = await fetch("/api/tickets", { cache: "no-store" });
      if (res.status === 401) {
        setAuthError("Inicia sesión para ver tus tickets.");
        setLoading(false);
        return;
      }
      const body = await res.json();
      if (!res.ok) {
        if (!silent) {
          toast.error(body.error || "No se pudieron cargar los tickets");
          setLoadError(body.error || "No se pudieron cargar los tickets.");
        }
        setLoading(false);
        return;
      }
      setTickets(Array.isArray(body.tickets) ? body.tickets : []);
      setLoadError(null);
      setLoading(false);
    } catch {
      if (!silent) {
        toast.error("Error de red");
        setLoadError("No hay conexión con el servicio de soporte.");
      }
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const fetchMessages = useCallback(async (ticketId: string, options?: { silent?: boolean }) => {
    const silent = options?.silent ?? false;
    if (!silent) setLoadingMessages(true);
    try {
      const res = await fetch(`/api/tickets/${ticketId}/messages`, { cache: "no-store" });
      const body = await res.json();
      if (!res.ok) {
        if (!silent) toast.error(body.error || "No se pudieron cargar los mensajes");
        return;
      }
      setMessagesByTicket((prev) => ({
        ...prev,
        [ticketId]: Array.isArray(body.messages) ? body.messages : []
      }));
    } catch {
      if (!silent) toast.error("Error cargando mensajes del ticket");
    } finally {
      if (!silent) setLoadingMessages(false);
    }
  }, []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const errors: { subject?: string; message?: string } = {};
    if (subject.trim().length < 4) errors.subject = "El asunto necesita al menos 4 caracteres.";
    if (message.trim().length < 10) errors.message = "El mensaje necesita al menos 10 caracteres.";
    setFormErrors(errors);
    if (errors.subject || errors.message) {
      toast.error("Revisa el formulario: asunto mínimo 4 caracteres y mensaje mínimo 10.");
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch("/api/tickets", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ subject, message })
      });
      const body = await res.json();
      if (!res.ok) {
        toast.error(body.error || "Error enviando ticket");
        setSubmitting(false);
        return;
      }
      toast.success("Ticket enviado. NitroBot ya está revisándolo.");
      setSubject("");
      setMessage("");
      setFormErrors({});
      setComposing(false);
      setStatusFilter("all");
      setQuery("");
      await refresh();
      if (body.ticketId) {
        setSelectedId(body.ticketId);
        await fetchMessages(body.ticketId);
      }
    } catch {
      toast.error("Error de red");
    } finally {
      setSubmitting(false);
    }
  };

  const sendReply = async (e: React.FormEvent | React.KeyboardEvent) => {
    e.preventDefault();
    if (!selected || replyMessage.trim().length < 1 || sendingReply) {
      return;
    }

    setSendingReply(true);
    try {
      const res = await fetch(`/api/tickets/${selected.id}/messages`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: replyMessage })
      });
      const body = await res.json();
      if (!res.ok) {
        toast.error(body.error || "No se pudo enviar el mensaje");
        return;
      }

      setReplyMessage("");
      await fetchMessages(selected.id);
      await refresh({ silent: true });
      replyRef.current?.focus();
    } catch {
      toast.error("Error enviando respuesta");
    } finally {
      setSendingReply(false);
    }
  };

  const selected = tickets.find((t) => t.id === selectedId) ?? tickets[0] ?? null;
  const selectedMessages = selected ? messagesByTicket[selected.id] || [] : [];

  useEffect(() => {
    if (!selected?.id) return;
    if (messagesByTicket[selected.id]) return;
    fetchMessages(selected.id);
  }, [selected?.id, fetchMessages]);

  // Light polling: NitroBot and human replies appear without a manual reload.
  useEffect(() => {
    if (!selected?.id || composing) return;
    const ticketId = selected.id;
    const interval = window.setInterval(() => {
      if (document.visibilityState !== "visible") return;
      void fetchMessages(ticketId, { silent: true });
      void refresh({ silent: true });
    }, 15000);
    return () => window.clearInterval(interval);
  }, [selected?.id, composing, fetchMessages, refresh]);

  useEffect(() => {
    const node = threadRef.current;
    if (!node) return;
    if (messageCountRef.current === selectedMessages.length) return;
    messageCountRef.current = selectedMessages.length;
    node.scrollTop = node.scrollHeight;
  }, [selectedMessages.length, selected?.id]);

  const counts = useMemo(() => {
    const base: Record<StatusFilter, number> = {
      all: tickets.length,
      open: 0,
      answered: 0,
      closed: 0
    };
    for (const ticket of tickets) {
      if (ticket.status in base) base[ticket.status] += 1;
    }
    return base;
  }, [tickets]);

  const visibleTickets = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return tickets.filter((ticket) => {
      const matchesStatus = statusFilter === "all" || ticket.status === statusFilter;
      const matchesQuery = needle.length === 0 || ticket.subject.toLowerCase().includes(needle);
      return matchesStatus && matchesQuery;
    });
  }, [tickets, statusFilter, query]);

  const handleRefresh = async () => {
    setRefreshing(true);
    await refresh();
    if (selected?.id) await fetchMessages(selected.id, { silent: true });
    setRefreshing(false);
  };

  const openCompose = () => {
    setComposing(true);
    setSelectedId(null);
    setFormErrors({});
  };

  if (authError) {
    return (
      <EmptyState
        icon={Lock}
        title={authError}
        description="Tu historial de soporte está vinculado a tu cuenta de NitroFlow. Inicia sesión con Google para crear tickets y seguir cada conversación."
        action={
          <Link href="/auth/login?next=/support" className={buttonClass("primary", "md")}>
            <LogIn size={14} />
            Iniciar sesión
          </Link>
        }
      />
    );
  }

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(280px,340px)_1fr]">
      <Card flush className="flex flex-col overflow-hidden">
        <div className="flex items-center justify-between gap-2 border-b border-border px-4 py-3">
          <div className="flex items-center gap-2">
            <Inbox size={16} className="text-accent" />
            <h2 className="text-sm font-semibold text-text">Mis tickets</h2>
            <Badge tone="neutral" className="tabular-nums">
              {tickets.length}
            </Badge>
          </div>
          <Button variant="primary" size="sm" onClick={openCompose}>
            <Plus size={14} />
            Nuevo
          </Button>
        </div>

        <div className="space-y-3 border-b border-border px-4 py-3">
          <div className="relative">
            <Search
              size={14}
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-text-muted"
            />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar por asunto"
              aria-label="Buscar tickets por asunto"
              className={SEARCH_CLASS}
            />
          </div>
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filtrar por estado">
            {FILTERS.map((filter) => {
              const active = statusFilter === filter.id;
              return (
                <button
                  key={filter.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setStatusFilter(filter.id)}
                  className={`inline-flex items-center gap-1.5 rounded-fluent border px-2.5 py-1 text-xs font-medium transition-colors duration-150 ${FOCUS_RING} ${
                    active
                      ? "border-accent/40 bg-accent/10 text-accent"
                      : "border-border text-text-muted hover:bg-surface-2 hover:text-text"
                  }`}
                >
                  {filter.label}
                  <span className="tabular-nums opacity-70">{counts[filter.id]}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className={`max-h-[46vh] lg:max-h-[62vh] ${SCROLL_AREA}`}>
          {loading ? (
            <div className="space-y-2 p-4" aria-hidden="true">
              {[0, 1, 2, 3].map((row) => (
                <div key={row} className="space-y-2 rounded-fluent border border-border p-3">
                  <div className="shimmer h-2.5 w-3/4 rounded bg-surface-2" />
                  <div className="shimmer h-2 w-1/3 rounded bg-surface-2" />
                </div>
              ))}
            </div>
          ) : loadError ? (
            <div className="p-3">
              <EmptyState
                icon={AlertTriangle}
                title="No pudimos cargar tus tickets"
                description={loadError}
                action={
                  <Button variant="secondary" size="sm" onClick={() => refresh()}>
                    <RefreshCw size={14} />
                    Reintentar
                  </Button>
                }
              />
            </div>
          ) : tickets.length === 0 ? (
            <div className="p-3">
              <EmptyState
                icon={LifeBuoy}
                title="Aún no tienes tickets"
                description="Abre el primero y cuéntanos qué está fallando en tu equipo."
                action={
                  <Button variant="primary" size="sm" onClick={openCompose}>
                    <Plus size={14} />
                    Crear ticket
                  </Button>
                }
              />
            </div>
          ) : visibleTickets.length === 0 ? (
            <div className="p-3">
              <EmptyState
                icon={Search}
                title="Ningún ticket coincide"
                description="Prueba con otro texto o cambia el filtro de estado."
                action={
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      setQuery("");
                      setStatusFilter("all");
                    }}
                  >
                    Limpiar filtros
                  </Button>
                }
              />
            </div>
          ) : (
            <ul role="list" className="divide-y divide-border">
              {visibleTickets.map((ticket) => {
                const active = !composing && selected?.id === ticket.id;
                const meta = STATUS_META[ticket.status] ?? STATUS_META.open;
                return (
                  <li key={ticket.id}>
                    <button
                      type="button"
                      aria-current={active ? "true" : undefined}
                      onClick={() => {
                        setSelectedId(ticket.id);
                        setComposing(false);
                        fetchMessages(ticket.id);
                      }}
                      className={`w-full border-l-2 px-4 py-3 text-left transition-colors duration-150 ${FOCUS_RING} ${
                        active
                          ? "border-accent bg-surface-2"
                          : "border-transparent hover:bg-surface-2"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="line-clamp-2 text-sm font-medium text-text">
                          {ticket.subject}
                        </span>
                        <Badge tone={meta.tone}>{meta.label}</Badge>
                      </div>
                      <div className="mt-1.5 flex items-center gap-2 text-xs text-text-muted">
                        <span className="tabular-nums">{formatRelative(ticket.created_at)}</span>
                        {!ticket.ai_enabled || ticket.claimed_by ? (
                          <span className="inline-flex items-center gap-1 text-success">
                            <Headset size={12} />
                            Soporte humano
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1">
                            <Bot size={12} />
                            NitroBot
                          </span>
                        )}
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </Card>

      <Card className="min-w-0">
        {composing || (!selected && !loading) ? (
          <form onSubmit={submit} className="space-y-5">
            <header className="space-y-1">
              <h2 className="text-lg font-semibold tracking-tight text-text">Nuevo ticket</h2>
              <p className="text-sm text-text-muted">
                Cuéntanos qué pasa. NitroBot responde en segundos y, si el caso lo requiere, una
                persona del equipo toma la conversación.
              </p>
            </header>

            <Field
              id="ticket-subject"
              label="Asunto"
              hint={`Resume el problema en una frase · ${subject.length}/120`}
              error={formErrors.subject}
            >
              {(control) => (
                <input
                  {...control}
                  value={subject}
                  onChange={(e) => {
                    setSubject(e.target.value);
                    if (formErrors.subject) {
                      setFormErrors((prev) => ({ ...prev, subject: undefined }));
                    }
                  }}
                  placeholder="El optimizador se cierra al analizar el registro"
                  className={inputClass}
                  maxLength={120}
                  required
                />
              )}
            </Field>

            <Field
              id="ticket-message"
              label="Descripción"
              error={formErrors.message}
              hint="Incluye qué esperabas, qué ocurrió y los pasos para reproducirlo."
            >
              {(control) => (
                <textarea
                  {...control}
                  value={message}
                  onChange={(e) => {
                    setMessage(e.target.value);
                    if (formErrors.message) {
                      setFormErrors((prev) => ({ ...prev, message: undefined }));
                    }
                  }}
                  placeholder="Ej.: al pulsar «Limpieza profunda» en Windows 11 24H2 la app se cierra tras el análisis. Reinicié el equipo y sigue pasando."
                  rows={8}
                  className={`${inputClass} h-auto resize-y py-2 leading-relaxed`}
                  maxLength={5000}
                  required
                />
              )}
            </Field>

            <div className="rounded-fluent border border-border bg-surface-2 p-4">
              <p className="text-xs font-semibold uppercase tracking-wider text-text-muted">
                Datos que aceleran la resolución
              </p>
              <ul className="mt-3 grid gap-2 sm:grid-cols-2">
                {[
                  "Versión de NitroFlow y de Windows",
                  "Módulo donde ocurre (limpieza, registro, inicio…)",
                  "Mensaje de error exacto, si aparece",
                  "Si pasa siempre o solo a veces"
                ].map((tip) => (
                  <li key={tip} className="flex items-start gap-2 text-xs text-text-muted">
                    <CheckCircle2 size={14} className="mt-0.5 shrink-0 text-success" />
                    {tip}
                  </li>
                ))}
              </ul>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs tabular-nums text-text-muted">{message.length} / 5000</p>
              <div className="flex items-center gap-2">
                {tickets.length > 0 ? (
                  <Button variant="ghost" size="md" onClick={() => setComposing(false)}>
                    Cancelar
                  </Button>
                ) : null}
                <Button type="submit" variant="primary" size="md" disabled={submitting}>
                  {submitting ? (
                    <Loader2 size={14} className="animate-spin" />
                  ) : (
                    <Send size={14} />
                  )}
                  {submitting ? "Enviando…" : "Enviar ticket"}
                </Button>
              </div>
            </div>
          </form>
        ) : selected ? (
          <div className="flex min-w-0 flex-col">
            <header className="flex flex-wrap items-start justify-between gap-3 border-b border-border pb-4">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-lg font-semibold tracking-tight text-text">
                    {selected.subject}
                  </h2>
                  <Badge tone={(STATUS_META[selected.status] ?? STATUS_META.open).tone}>
                    {(STATUS_META[selected.status] ?? STATUS_META.open).label}
                  </Badge>
                </div>
                <p className="mt-1 text-xs tabular-nums text-text-muted">
                  Creado el {formatDate(selected.created_at)}
                </p>
              </div>
              <IconButton
                label="Actualizar conversación"
                onClick={handleRefresh}
                disabled={refreshing}
              >
                <RefreshCw size={16} className={refreshing ? "animate-spin" : undefined} />
              </IconButton>
            </header>

            {!selected.ai_enabled ? (
              <div className="mt-4 flex items-start gap-2 rounded-fluent border border-warning/30 bg-warning/10 px-3 py-2 text-xs text-warning">
                <Headset size={14} className="mt-0.5 shrink-0" />
                <p>
                  Ticket tomado por soporte humano. NitroBot ya no responderá automáticamente en
                  esta conversación.
                </p>
              </div>
            ) : null}

            <div
              ref={threadRef}
              role="log"
              aria-label="Conversación del ticket"
              className={`mt-4 max-h-[46vh] min-h-[180px] space-y-3 pr-1 lg:max-h-[52vh] ${SCROLL_AREA}`}
            >
              {loadingMessages && selectedMessages.length === 0 ? (
                <ThreadSkeleton />
              ) : selectedMessages.length === 0 ? (
                <EmptyState
                  icon={MessageSquare}
                  title="Sin mensajes todavía"
                  description="En cuanto NitroBot procese el ticket verás aquí la conversación completa."
                />
              ) : (
                selectedMessages.map((m) => {
                  const meta = SENDER_META[m.sender] ?? SENDER_META.user;
                  const SenderIcon = meta.Icon;
                  return (
                    <article key={m.id} className="flex gap-3">
                      <span
                        className={`grid h-9 w-9 shrink-0 place-items-center rounded-full ${meta.chip}`}
                        aria-hidden="true"
                      >
                        <SenderIcon size={16} />
                      </span>
                      <div className={`min-w-0 flex-1 rounded-fluent border p-3 ${meta.bubble}`}>
                        <div className="flex flex-wrap items-baseline justify-between gap-2">
                          <span className="text-xs font-semibold text-text">{meta.label}</span>
                          <span className="text-xs tabular-nums text-text-muted">
                            {formatDate(m.created_at)}
                          </span>
                        </div>
                        <p className="mt-1.5 whitespace-pre-wrap break-words text-sm leading-relaxed text-text">
                          {m.body}
                        </p>
                      </div>
                    </article>
                  );
                })
              )}
            </div>

            <form onSubmit={sendReply} className="mt-4 border-t border-border pt-4">
              <label htmlFor="ticket-reply" className="sr-only">
                Responder al ticket
              </label>
              <textarea
                id="ticket-reply"
                ref={replyRef}
                value={replyMessage}
                onChange={(e) => setReplyMessage(e.target.value)}
                onKeyDown={(e) => {
                  if ((e.metaKey || e.ctrlKey) && e.key === "Enter") void sendReply(e);
                }}
                placeholder="Escribe un mensaje para soporte…"
                rows={3}
                maxLength={5000}
                className={`${inputClass} h-auto resize-y py-2 leading-relaxed`}
              />
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs text-text-muted">
                  Ctrl + Enter para enviar ·{" "}
                  <span className="tabular-nums">{replyMessage.length}/5000</span>
                </p>
                <Button
                  type="submit"
                  variant="primary"
                  size="md"
                  disabled={sendingReply || replyMessage.trim().length === 0}
                >
                  {sendingReply ? (
                    <Loader2 size={14} className="animate-spin" />
                  ) : (
                    <Send size={14} />
                  )}
                  {sendingReply ? "Enviando…" : "Enviar"}
                </Button>
              </div>
            </form>
          </div>
        ) : (
          <EmptyState
            icon={LifeBuoy}
            title="Selecciona o crea un ticket"
            description="Elige una conversación de la lista para ver el historial, o abre un ticket nuevo."
            action={
              <Button variant="primary" size="md" onClick={openCompose}>
                <Plus size={14} />
                Nuevo ticket
              </Button>
            }
          />
        )}
      </Card>
    </div>
  );
}

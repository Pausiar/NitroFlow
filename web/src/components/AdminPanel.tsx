"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import {
  AlertTriangle,
  ArrowRight,
  Bell,
  BellOff,
  Bot,
  CheckCircle2,
  ChevronRight,
  Copy,
  Headset,
  Inbox,
  LayoutDashboard,
  Loader2,
  MessageSquare,
  Plus,
  Power,
  RefreshCw,
  RotateCcw,
  Search,
  Send,
  ShieldAlert,
  Tag,
  Ticket as TicketIcon,
  Trash2,
  User,
  X
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Button, IconButton, buttonClass } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { Field, inputClass } from "@/components/ui/Field";

type Promo = {
  id: string;
  code: string;
  discount_percent: number;
  max_uses: number | null;
  uses: number;
  active: boolean;
};

type Ticket = {
  id: string;
  subject: string;
  message: string;
  status: string;
  ai_enabled: boolean;
  claimed_by: string | null;
  claimed_at: string | null;
  ai_response: string | null;
  ai_error_summary: string | null;
  created_at: string;
  user_id: string;
};

type TicketMessage = {
  id: string;
  sender: "user" | "ai" | "admin";
  sender_user_id: string | null;
  body: string;
  created_at: string;
};

type Alert = {
  id: string;
  title: string;
  message: string;
  resolved: boolean;
  created_at: string;
  ticket_id: string | null;
};

type Tab = "overview" | "promos" | "tickets" | "alerts";
type TicketStatusFilter = "all" | "open" | "answered" | "closed";
type TicketSort = "newest" | "oldest";

const STATUS_META: Record<string, { label: string; tone: "accent" | "success" | "neutral" }> = {
  open: { label: "Abierto", tone: "accent" },
  answered: { label: "Respondido", tone: "success" },
  closed: { label: "Cerrado", tone: "neutral" }
};

const statusMeta = (status: string) =>
  STATUS_META[status] ?? { label: status || "Desconocido", tone: "neutral" as const };

const SENDER_META = {
  ai: { label: "NitroBot", Icon: Bot, chip: "bg-accent/10 text-accent", bubble: "border-accent/30 bg-accent/10" },
  admin: { label: "Soporte", Icon: Headset, chip: "bg-success/10 text-success", bubble: "border-success/30 bg-success/10" },
  user: { label: "Usuario", Icon: User, chip: "bg-surface-2 text-text-muted", bubble: "border-border bg-surface-2" }
} as const;

const TAB_DESCRIPTIONS: Record<Tab, string> = {
  overview: "Estado de la cola de soporte y de los avisos del asistente.",
  promos: "Códigos de uso interno. No se publican ni se muestran en la web.",
  tickets: "Todas las conversaciones. Toma un ticket para responder como humano.",
  alerts: "Avisos generados por NitroBot. Resolverlos los archiva para todo el equipo."
};

const SCROLL_AREA =
  "overflow-y-auto [scrollbar-width:thin] [scrollbar-color:rgb(var(--nf-text-muted)/0.45)_transparent]";

const SEARCH_CLASS =
  "h-9 w-full rounded-fluent border border-border bg-surface pl-9 pr-3 text-sm text-text placeholder:text-text-muted transition-colors duration-150 focus:border-accent focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/25";

const SELECT_CLASS =
  "h-9 rounded-fluent border border-border bg-surface px-3 text-sm text-text transition-colors duration-150 focus:border-accent focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/25";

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

const readJson = async (res: Response) => {
  try {
    return await res.json();
  } catch {
    return {};
  }
};

function SkeletonRows({ rows = 3 }: { rows?: number }) {
  return (
    <div className="space-y-3" aria-hidden="true">
      {Array.from({ length: rows }).map((_, index) => (
        <Card key={index} className="space-y-2 p-4">
          <div className="shimmer h-3 w-1/3 rounded bg-surface-2" />
          <div className="shimmer h-2.5 w-2/3 rounded bg-surface-2" />
        </Card>
      ))}
    </div>
  );
}

/** Keyboard-operable confirmation: Escape closes, Tab stays inside, focus returns to the trigger. */
function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel,
  loading,
  onConfirm,
  onCancel
}: {
  open: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  loading: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const panelRef = useRef<HTMLDivElement | null>(null);
  const cancelRef = useRef<HTMLButtonElement | null>(null);
  const restoreRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!open) return;
    restoreRef.current = document.activeElement as HTMLElement | null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    cancelRef.current?.focus();

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onCancel();
        return;
      }
      if (event.key !== "Tab") return;
      const panel = panelRef.current;
      if (!panel) return;
      const focusables = Array.from(
        panel.querySelectorAll<HTMLElement>(
          'button:not([disabled]), [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
        )
      );
      if (focusables.length === 0) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      const active = document.activeElement;
      if (!panel.contains(active)) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus();
        return;
      }
      if (event.shiftKey && active === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && active === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previousOverflow;
      restoreRef.current?.focus();
    };
  }, [open, onCancel]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-bg/80" onClick={onCancel} aria-hidden="true" />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="confirm-dialog-title"
        aria-describedby="confirm-dialog-description"
        className="relative w-full max-w-md rounded-fluent-lg border border-border bg-surface p-5 shadow-fluent-lg"
      >
        <div className="flex items-start gap-3">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-fluent bg-error/10 text-error">
            <AlertTriangle size={18} />
          </span>
          <div className="min-w-0 flex-1">
            <h2 id="confirm-dialog-title" className="text-base font-semibold text-text">
              {title}
            </h2>
            <p id="confirm-dialog-description" className="mt-1 text-sm text-text-muted">
              {description}
            </p>
          </div>
          <IconButton label="Cerrar diálogo" onClick={onCancel}>
            <X size={16} />
          </IconButton>
        </div>
        <div className="mt-5 flex justify-end gap-2">
          <button
            ref={cancelRef}
            type="button"
            className={buttonClass("secondary", "md")}
            onClick={onCancel}
          >
            Cancelar
          </button>
          <Button variant="danger" size="md" onClick={onConfirm} disabled={loading}>
            {loading ? <Loader2 size={14} className="animate-spin" /> : <Trash2 size={14} />}
            {loading ? "Eliminando…" : confirmLabel}
          </Button>
        </div>
      </div>
    </div>
  );
}

function MessageThread({
  messages,
  loading,
  emptyDescription
}: {
  messages: TicketMessage[] | undefined;
  loading: boolean;
  emptyDescription: string;
}) {
  if (loading && !messages) {
    return (
      <div className="space-y-2" aria-hidden="true">
        {[0, 1].map((row) => (
          <div key={row} className="space-y-2 rounded-fluent border border-border bg-surface-2 p-3">
            <div className="shimmer h-2.5 w-24 rounded bg-border" />
            <div className="shimmer h-2.5 w-full rounded bg-border" />
          </div>
        ))}
      </div>
    );
  }

  if (!messages || messages.length === 0) {
    return (
      <div className="rounded-fluent border border-border bg-surface-2 px-4 py-6 text-center">
        <MessageSquare size={18} className="mx-auto text-text-muted" />
        <p className="mt-2 text-sm font-medium text-text">Sin mensajes</p>
        <p className="mt-1 text-xs text-text-muted">{emptyDescription}</p>
      </div>
    );
  }

  return (
    <div className={`max-h-72 space-y-2 pr-1 ${SCROLL_AREA}`}>
      {messages.map((m) => {
        const meta = SENDER_META[m.sender] ?? SENDER_META.user;
        const SenderIcon = meta.Icon;
        return (
          <div key={m.id} className={`flex items-start gap-2 rounded-fluent border p-3 ${meta.bubble}`}>
            <span className={`mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full ${meta.chip}`}>
              <SenderIcon size={13} />
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <span className="text-xs font-semibold text-text">{meta.label}</span>
                <span className="text-xs tabular-nums text-text-muted">{formatDate(m.created_at)}</span>
              </div>
              <p className="mt-1 whitespace-pre-wrap break-words text-sm leading-relaxed text-text">
                {m.body}
              </p>
            </div>
          </div>
        );
      })}
    </div>
  );
}

function StatCard({
  label,
  value,
  icon: Icon,
  tone = "neutral",
  hint
}: {
  label: string;
  value: number;
  icon: LucideIcon;
  tone?: "accent" | "success" | "warning" | "neutral";
  hint?: string;
}) {
  const tones: Record<string, string> = {
    accent: "bg-accent/10 text-accent",
    success: "bg-success/10 text-success",
    warning: "bg-warning/10 text-warning",
    neutral: "bg-surface-2 text-text-muted"
  };
  return (
    <Card className="p-4">
      <div className="flex items-start justify-between gap-3">
        <p className="text-xs font-medium uppercase tracking-wider text-text-muted">{label}</p>
        <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-fluent ${tones[tone]}`}>
          <Icon size={15} />
        </span>
      </div>
      <p className="mt-3 text-3xl font-semibold tabular-nums tracking-tight text-text">{value}</p>
      {hint ? <p className="mt-1 text-xs text-text-muted">{hint}</p> : null}
    </Card>
  );
}

export function AdminPanel() {
  const [tab, setTab] = useState<Tab>("overview");
  const [promos, setPromos] = useState<Promo[]>([]);
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [messagesByTicket, setMessagesByTicket] = useState<Record<string, TicketMessage[]>>({});
  const [replyByTicket, setReplyByTicket] = useState<Record<string, string>>({});
  const [sendingByTicket, setSendingByTicket] = useState<Record<string, boolean>>({});
  const [claimingByTicket, setClaimingByTicket] = useState<Record<string, boolean>>({});
  const [openTicketId, setOpenTicketId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const [code, setCode] = useState("");
  const [discount, setDiscount] = useState(20);
  const [maxUses, setMaxUses] = useState<number | "">(50);

  const [loadError, setLoadError] = useState<string | null>(null);
  const [forbidden, setForbidden] = useState(false);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const [loadingMessages, setLoadingMessages] = useState<Record<string, boolean>>({});
  const [creatingPromo, setCreatingPromo] = useState(false);
  const [promoErrors, setPromoErrors] = useState<{ code?: string; discount?: string; maxUses?: string }>({});
  const [deleteTarget, setDeleteTarget] = useState<Promo | null>(null);
  const [deletingPromo, setDeletingPromo] = useState(false);
  const [togglingPromo, setTogglingPromo] = useState<Record<string, boolean>>({});
  const [ticketQuery, setTicketQuery] = useState("");
  const [ticketStatus, setTicketStatus] = useState<TicketStatusFilter>("all");
  const [ticketSort, setTicketSort] = useState<TicketSort>("newest");
  const [updatingAlerts, setUpdatingAlerts] = useState<Record<string, boolean>>({});
  const [showResolved, setShowResolved] = useState(false);

  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const fetchAll = useCallback(async (options?: { silent?: boolean }) => {
    const silent = options?.silent ?? false;
    if (!silent) setLoading(true);
    try {
      const [p, t, a] = await Promise.all([
        fetch("/api/admin/promos", { cache: "no-store" }),
        fetch("/api/admin/tickets", { cache: "no-store" }),
        fetch("/api/admin/alerts", { cache: "no-store" })
      ]);
      const [pb, tb, ab] = await Promise.all([readJson(p), readJson(t), readJson(a)]);

      if (p.status === 403 || t.status === 403 || a.status === 403) {
        setForbidden(true);
      } else {
        setForbidden(false);
      }

      const failures: string[] = [];
      if (p.ok && Array.isArray(pb.promos)) setPromos(pb.promos);
      else failures.push("los códigos");
      if (t.ok && Array.isArray(tb.tickets)) setTickets(tb.tickets);
      else failures.push("los tickets");
      if (a.ok && Array.isArray(ab.alerts)) setAlerts(ab.alerts);
      else failures.push("las alertas");

      if (failures.length === 3) {
        if (!silent) setLoadError("No se pudieron cargar los datos del panel.");
      } else {
        setLoadError(null);
        if (failures.length > 0 && !silent) {
          toast.error(`No se pudieron cargar ${failures.join(", ")}.`);
        }
      }
      setLastUpdated(new Date());
    } catch {
      if (!silent) {
        toast.error("Error cargando datos del admin");
        setLoadError("Sin conexión con el panel de administración.");
      }
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchAll();
  }, [fetchAll]);

  // Silent background refresh: new tickets and alerts arrive without a reload.
  useEffect(() => {
    const interval = window.setInterval(() => {
      if (document.visibilityState !== "visible") return;
      if (deleteTarget) return;
      void fetchAll({ silent: true });
    }, 30000);
    return () => window.clearInterval(interval);
  }, [fetchAll, deleteTarget]);

  const fetchTicketMessages = useCallback(async (ticketId: string) => {
    setLoadingMessages((prev) => ({ ...prev, [ticketId]: true }));
    try {
      const res = await fetch(`/api/tickets/${ticketId}/messages`, { cache: "no-store" });
      const body = await readJson(res);
      if (!res.ok) {
        toast.error(body.error || "Error cargando mensajes");
        return;
      }
      setMessagesByTicket((prev) => ({
        ...prev,
        [ticketId]: Array.isArray(body.messages) ? body.messages : []
      }));
    } catch {
      toast.error("Error de red cargando chat del ticket");
    } finally {
      setLoadingMessages((prev) => ({ ...prev, [ticketId]: false }));
    }
  }, []);

  const claimTicket = async (ticketId: string) => {
    setClaimingByTicket((prev) => ({ ...prev, [ticketId]: true }));
    try {
      const res = await fetch(`/api/admin/tickets/${ticketId}/claim`, { method: "POST" });
      const body = await readJson(res);
      if (!res.ok) {
        toast.error(body.error || "No se pudo tomar el ticket");
        return;
      }
      toast.success("Ticket tomado por soporte. IA desactivada en este ticket.");
      await fetchAll();
      await fetchTicketMessages(ticketId);
    } catch {
      toast.error("Error de red");
    } finally {
      setClaimingByTicket((prev) => ({ ...prev, [ticketId]: false }));
    }
  };

  const sendAdminReply = async (ticketId: string, e: React.FormEvent) => {
    e.preventDefault();
    const message = (replyByTicket[ticketId] || "").trim();
    if (!message) return;

    setSendingByTicket((prev) => ({ ...prev, [ticketId]: true }));
    try {
      const res = await fetch(`/api/tickets/${ticketId}/messages`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message })
      });
      const body = await readJson(res);
      if (!res.ok) {
        toast.error(body.error || "No se pudo enviar la respuesta");
        return;
      }

      setReplyByTicket((prev) => ({ ...prev, [ticketId]: "" }));
      await fetchAll();
      await fetchTicketMessages(ticketId);
    } catch {
      toast.error("Error de red");
    } finally {
      setSendingByTicket((prev) => ({ ...prev, [ticketId]: false }));
    }
  };

  const toggleTicketOpen = (ticketId: string) => {
    setOpenTicketId((prev) => (prev === ticketId ? null : ticketId));
    if (!messagesByTicket[ticketId]) {
      fetchTicketMessages(ticketId);
    }
  };

  const openTicketFromList = (ticketId: string) => {
    setTab("tickets");
    setTicketQuery("");
    setTicketStatus("all");
    setOpenTicketId(ticketId);
    if (!messagesByTicket[ticketId]) {
      fetchTicketMessages(ticketId);
    }
  };

  const validatePromo = () => {
    const errors: { code?: string; discount?: string; maxUses?: string } = {};
    const trimmed = code.trim().toUpperCase();
    if (trimmed.length < 3 || trimmed.length > 32) {
      errors.code = "Entre 3 y 32 caracteres.";
    } else if (!/^[A-Z0-9_-]+$/.test(trimmed)) {
      errors.code = "Solo letras, números, guiones y guiones bajos.";
    }
    if (!Number.isInteger(discount) || discount < 1 || discount > 100) {
      errors.discount = "Un entero entre 1 y 100.";
    }
    if (maxUses !== "" && (!Number.isInteger(maxUses) || maxUses < 1)) {
      errors.maxUses = "Un entero mayor que 0, o vacío para uso ilimitado.";
    }
    return errors;
  };

  const createPromo = async (e: React.FormEvent) => {
    e.preventDefault();
    const errors = validatePromo();
    setPromoErrors(errors);
    if (errors.code || errors.discount || errors.maxUses) {
      toast.error("Revisa los datos del código.");
      return;
    }
    setCreatingPromo(true);
    try {
      const res = await fetch("/api/admin/promos", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code: code.trim().toUpperCase(),
          discount_percent: Number(discount),
          max_uses: maxUses === "" ? null : Number(maxUses)
        })
      });
      const body = await readJson(res);
      if (!res.ok) {
        toast.error(body.error || "Error creando promo");
        return;
      }
      toast.success("Código creado");
      setCode("");
      setDiscount(20);
      setMaxUses(50);
      setPromoErrors({});
      fetchAll();
    } catch {
      toast.error("Error de red");
    } finally {
      setCreatingPromo(false);
    }
  };

  const closeDeleteDialog = useCallback(() => setDeleteTarget(null), []);

  const confirmDeletePromo = async () => {
    if (!deleteTarget) return;
    setDeletingPromo(true);
    try {
      const res = await fetch(`/api/admin/promos/${deleteTarget.id}`, { method: "DELETE" });
      if (res.ok) {
        toast.success(`Código ${deleteTarget.code} eliminado`);
        setDeleteTarget(null);
        fetchAll();
      } else {
        const body = await readJson(res);
        toast.error(body.error || "Error eliminando");
      }
    } catch {
      toast.error("Error de red eliminando el código");
    } finally {
      setDeletingPromo(false);
    }
  };

  const togglePromo = async (promo: Promo) => {
    const nextActive = !promo.active;
    setTogglingPromo((prev) => ({ ...prev, [promo.id]: true }));
    setPromos((prev) => prev.map((p) => (p.id === promo.id ? { ...p, active: nextActive } : p)));
    try {
      const res = await fetch(`/api/admin/promos/${promo.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ active: nextActive })
      });
      if (!res.ok) {
        const body = await readJson(res);
        toast.error(body.error || "No se pudo actualizar el código");
        setPromos((prev) => prev.map((p) => (p.id === promo.id ? { ...p, active: promo.active } : p)));
        return;
      }
      toast.success(nextActive ? "Código activado" : "Código desactivado");
    } catch {
      toast.error("Error de red");
      setPromos((prev) => prev.map((p) => (p.id === promo.id ? { ...p, active: promo.active } : p)));
    } finally {
      setTogglingPromo((prev) => ({ ...prev, [promo.id]: false }));
    }
  };

  const copyTicketId = async (ticketId: string) => {
    try {
      await navigator.clipboard.writeText(ticketId);
      toast.success("ID copiado al portapapeles");
    } catch {
      toast.error("El navegador no permitió copiar el ID");
    }
  };

  const setAlertResolved = async (alertId: string, resolved: boolean) => {
    setUpdatingAlerts((prev) => ({ ...prev, [alertId]: true }));
    setAlerts((prev) => prev.map((a) => (a.id === alertId ? { ...a, resolved } : a)));
    const rollback = () =>
      setAlerts((prev) => prev.map((a) => (a.id === alertId ? { ...a, resolved: !resolved } : a)));
    try {
      const res = await fetch(`/api/admin/alerts/${alertId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ resolved })
      });
      const body = await readJson(res);
      if (!res.ok) {
        toast.error(body.error || "No se pudo actualizar la alerta");
        rollback();
      }
    } catch {
      toast.error("Error de red actualizando la alerta");
      rollback();
    } finally {
      setUpdatingAlerts((prev) => ({ ...prev, [alertId]: false }));
    }
  };

  const visibleAlerts = useMemo(
    () => alerts.filter((a) => showResolved || !a.resolved),
    [alerts, showResolved]
  );

  const stats = useMemo(() => {
    const pending = alerts.filter((a) => !a.resolved);
    return {
      promos: promos.length,
      activePromos: promos.filter((p) => p.active).length,
      tickets: tickets.length,
      openTickets: tickets.filter((t) => t.status === "open").length,
      alerts: alerts.length,
      pendingAlerts: pending.length,
      resolvedAlerts: alerts.length - pending.length,
      humanTickets: tickets.filter((t) => !t.ai_enabled).length
    };
  }, [promos, tickets, alerts]);

  const visibleTickets = useMemo(() => {
    const needle = ticketQuery.trim().toLowerCase();
    const filtered = tickets.filter((t) => {
      const matchesStatus = ticketStatus === "all" || t.status === ticketStatus;
      const matchesQuery =
        needle.length === 0 ||
        t.subject.toLowerCase().includes(needle) ||
        (t.user_id || "").toLowerCase().includes(needle);
      return matchesStatus && matchesQuery;
    });
    return filtered.sort((a, b) => {
      const left = Date.parse(a.created_at) || 0;
      const right = Date.parse(b.created_at) || 0;
      return ticketSort === "newest" ? right - left : left - right;
    });
  }, [tickets, ticketQuery, ticketStatus, ticketSort]);

  const recentTickets = useMemo(
    () =>
      [...tickets]
        .sort((a, b) => (Date.parse(b.created_at) || 0) - (Date.parse(a.created_at) || 0))
        .slice(0, 5),
    [tickets]
  );

  const recentAlerts = useMemo(
    () => alerts.filter((a) => !a.resolved).slice(0, 3),
    [alerts]
  );

  const aiCount = tickets.length - stats.humanTickets;
  const aiShare = tickets.length > 0 ? Math.round((aiCount / tickets.length) * 100) : 0;

  const tabs: { id: Tab; label: string; icon: LucideIcon; badge?: number }[] = [
    { id: "overview", label: "Resumen", icon: LayoutDashboard },
    { id: "promos", label: "Códigos", icon: Tag, badge: stats.activePromos },
    { id: "tickets", label: "Tickets", icon: TicketIcon, badge: stats.openTickets },
    { id: "alerts", label: "Alertas IA", icon: AlertTriangle, badge: stats.pendingAlerts }
  ];

  const onTabKeyDown = (event: React.KeyboardEvent, index: number) => {
    const keys = ["ArrowDown", "ArrowUp", "ArrowRight", "ArrowLeft", "Home", "End"];
    if (!keys.includes(event.key)) return;
    event.preventDefault();
    let next = index;
    if (event.key === "ArrowDown" || event.key === "ArrowRight") next = (index + 1) % tabs.length;
    if (event.key === "ArrowUp" || event.key === "ArrowLeft") next = (index - 1 + tabs.length) % tabs.length;
    if (event.key === "Home") next = 0;
    if (event.key === "End") next = tabs.length - 1;
    setTab(tabs[next].id);
    tabRefs.current[next]?.focus();
  };

  const filtersActive = ticketQuery.trim().length > 0 || ticketStatus !== "all";

  const renderContent = () => {
    if (forbidden) {
      return (
        <EmptyState
          icon={ShieldAlert}
          title="Tu sesión no tiene permisos de administrador"
          description="El panel requiere el rol admin en Supabase. Vuelve a tu panel o inicia sesión con una cuenta autorizada."
          action={
            <Link href="/dashboard" className={buttonClass("secondary", "md")}>
              <LayoutDashboard size={14} />
              Ir a mi panel
            </Link>
          }
        />
      );
    }

    if (loading) {
      return tab === "overview" ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3" aria-hidden="true">
          {Array.from({ length: 6 }).map((_, index) => (
            <Card key={index} className="space-y-3 p-4">
              <div className="shimmer h-2.5 w-24 rounded bg-surface-2" />
              <div className="shimmer h-8 w-16 rounded bg-surface-2" />
            </Card>
          ))}
        </div>
      ) : (
        <SkeletonRows rows={4} />
      );
    }

    if (loadError) {
      return (
        <EmptyState
          icon={AlertTriangle}
          title="No pudimos cargar el panel"
          description={loadError}
          action={
            <Button variant="secondary" size="md" onClick={() => fetchAll()}>
              <RefreshCw size={14} />
              Reintentar
            </Button>
          }
        />
      );
    }

    if (tab === "overview") {
      return (
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            <StatCard label="Tickets abiertos" value={stats.openTickets} icon={TicketIcon} tone="accent" hint={`${stats.tickets} en total`} />
            <StatCard label="Alertas pendientes" value={stats.pendingAlerts} icon={AlertTriangle} tone="warning" hint={`${stats.alerts} generadas`} />
            <StatCard label="Códigos activos" value={stats.activePromos} icon={Tag} tone="success" hint={`${stats.promos} creados`} />
            <StatCard label="Atendidos por humanos" value={stats.humanTickets} icon={Headset} hint="Tickets con NitroBot desactivado" />
            <StatCard label="Atendidos por NitroBot" value={aiCount} icon={Bot} hint={`${aiShare}% de la cola`} />
            <StatCard label="Alertas totales" value={stats.alerts} icon={Bell} hint="Histórico del asistente" />
          </div>

          <div className="grid gap-4 xl:grid-cols-[1.5fr_1fr]">
            <Card flush className="overflow-hidden">
              <div className="flex items-center justify-between gap-2 border-b border-border px-4 py-3">
                <h3 className="text-sm font-semibold text-text">Actividad reciente</h3>
                <Button variant="ghost" size="sm" onClick={() => setTab("tickets")}>
                  Ver todos
                  <ArrowRight size={14} />
                </Button>
              </div>
              {recentTickets.length === 0 ? (
                <div className="p-4">
                  <EmptyState
                    icon={Inbox}
                    title="Todavía no hay tickets"
                    description="Cuando alguien escriba a soporte aparecerá aquí la actividad más reciente."
                  />
                </div>
              ) : (
                <ul role="list" className="divide-y divide-border">
                  {recentTickets.map((t) => {
                    const meta = statusMeta(t.status);
                    return (
                      <li key={t.id}>
                        <button
                          type="button"
                          onClick={() => openTicketFromList(t.id)}
                          className={`flex w-full items-center gap-3 px-4 py-3 text-left transition-colors duration-150 hover:bg-surface-2 ${FOCUS_RING}`}
                        >
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-medium text-text">{t.subject}</p>
                            <p className="mt-0.5 text-xs tabular-nums text-text-muted">
                              {formatRelative(t.created_at)} · usuario {(t.user_id || "desconocido").slice(0, 8)}
                            </p>
                          </div>
                          <Badge tone={meta.tone}>{meta.label}</Badge>
                          <ChevronRight size={15} className="shrink-0 text-text-muted" />
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </Card>

            <div className="space-y-4">
              <Card>
                <h3 className="text-sm font-semibold text-text">Reparto de la atención</h3>
                <p className="mt-1 text-xs text-text-muted">
                  Quién responde ahora mismo cada conversación.
                </p>
                {tickets.length === 0 ? (
                  <p className="mt-4 text-sm text-text-muted">Sin tickets que repartir.</p>
                ) : (
                  <>
                    <div
                      className="mt-4 flex h-2 w-full overflow-hidden rounded-full bg-surface-2"
                      role="img"
                      aria-label={`NitroBot atiende ${aiCount} de ${tickets.length} tickets; soporte humano atiende ${stats.humanTickets}.`}
                    >
                      <div className="h-full bg-accent" style={{ width: `${aiShare}%` }} />
                      <div className="h-full bg-success" style={{ width: `${100 - aiShare}%` }} />
                    </div>
                    <ul className="mt-3 space-y-2">
                      <li className="flex items-center justify-between gap-2 text-sm">
                        <span className="flex items-center gap-2 text-text-muted">
                          <span className="h-2 w-2 rounded-full bg-accent" aria-hidden="true" />
                          NitroBot
                        </span>
                        <span className="tabular-nums text-text">
                          {aiCount} · {aiShare}%
                        </span>
                      </li>
                      <li className="flex items-center justify-between gap-2 text-sm">
                        <span className="flex items-center gap-2 text-text-muted">
                          <span className="h-2 w-2 rounded-full bg-success" aria-hidden="true" />
                          Soporte humano
                        </span>
                        <span className="tabular-nums text-text">
                          {stats.humanTickets} · {100 - aiShare}%
                        </span>
                      </li>
                    </ul>
                  </>
                )}
              </Card>

              <Card flush className="overflow-hidden">
                <div className="flex items-center justify-between gap-2 border-b border-border px-4 py-3">
                  <h3 className="text-sm font-semibold text-text">Alertas recientes</h3>
                  <Button variant="ghost" size="sm" onClick={() => setTab("alerts")}>
                    Ver todas
                    <ArrowRight size={14} />
                  </Button>
                </div>
                {recentAlerts.length === 0 ? (
                  <div className="p-4">
                    <EmptyState
                      icon={CheckCircle2}
                      title="Sin alertas pendientes"
                      description="El asistente no ha reportado incidencias recientes."
                    />
                  </div>
                ) : (
                  <ul role="list" className="divide-y divide-border">
                    {recentAlerts.map((a) => (
                      <li key={a.id} className="px-4 py-3">
                        <p className="line-clamp-1 text-sm font-medium text-text">{a.title}</p>
                        <p className="mt-0.5 line-clamp-2 text-xs text-text-muted">{a.message}</p>
                        <p className="mt-1 text-xs tabular-nums text-text-muted">
                          {formatRelative(a.created_at)}
                        </p>
                      </li>
                    ))}
                  </ul>
                )}
              </Card>
            </div>
          </div>
        </div>
      );
    }

    if (tab === "promos") {
      return (
        <div className="space-y-4">
          <Card>
            <form onSubmit={createPromo} className="space-y-4">
              <div className="flex items-start gap-3">
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-fluent bg-accent/10 text-accent">
                  <Plus size={17} />
                </span>
                <div>
                  <h3 className="text-sm font-semibold text-text">Nuevo código promocional</h3>
                  <p className="mt-0.5 text-xs text-text-muted">
                    Gestión interna de códigos. Ninguno se anuncia en la web pública.
                  </p>
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <Field
                  id="promo-code"
                  label="Código"
                  hint="De 3 a 32 caracteres: A-Z, 0-9, - y _"
                  error={promoErrors.code}
                >
                  {(control) => (
                    <input
                      {...control}
                      value={code}
                      onChange={(e) => {
                        setCode(e.target.value.toUpperCase());
                        if (promoErrors.code) setPromoErrors((prev) => ({ ...prev, code: undefined }));
                      }}
                      placeholder="NITRO-20"
                      maxLength={32}
                      required
                      className={`${inputClass} font-mono tracking-wide`}
                    />
                  )}
                </Field>
                <Field
                  id="promo-discount"
                  label="Descuento (%)"
                  hint="Entero entre 1 y 100"
                  error={promoErrors.discount}
                >
                  {(control) => (
                    <input
                      {...control}
                      type="number"
                      value={discount}
                      onChange={(e) => {
                        setDiscount(Number(e.target.value));
                        if (promoErrors.discount) {
                          setPromoErrors((prev) => ({ ...prev, discount: undefined }));
                        }
                      }}
                      min={1}
                      max={100}
                      required
                      className={`${inputClass} tabular-nums`}
                    />
                  )}
                </Field>
                <Field
                  id="promo-max-uses"
                  label="Usos máximos"
                  hint="Vacío = sin límite"
                  error={promoErrors.maxUses}
                >
                  {(control) => (
                    <input
                      {...control}
                      type="number"
                      value={maxUses}
                      onChange={(e) => {
                        setMaxUses(e.target.value === "" ? "" : Number(e.target.value));
                        if (promoErrors.maxUses) {
                          setPromoErrors((prev) => ({ ...prev, maxUses: undefined }));
                        }
                      }}
                      min={1}
                      placeholder="50"
                      className={`${inputClass} tabular-nums`}
                    />
                  )}
                </Field>
              </div>

              <div className="flex justify-end">
                <Button type="submit" variant="primary" size="md" disabled={creatingPromo}>
                  {creatingPromo ? <Loader2 size={14} className="animate-spin" /> : <Plus size={14} />}
                  {creatingPromo ? "Creando…" : "Crear código"}
                </Button>
              </div>
            </form>
          </Card>

          <Card flush className="overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3">
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-semibold text-text">Códigos creados</h3>
                <Badge tone="neutral" className="tabular-nums">
                  {promos.length}
                </Badge>
              </div>
              <p className="text-xs text-text-muted">
                Desactiva un código para conservarlo sin que pueda usarse.
              </p>
            </div>

            {promos.length === 0 ? (
              <div className="p-4">
                <EmptyState
                  icon={Tag}
                  title="No hay códigos"
                  description="Crea el primero con el formulario de arriba. Solo el equipo de administración puede verlos."
                />
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[680px] text-sm">
                  <thead className="sticky top-0 z-10 bg-surface-2 text-left text-xs uppercase tracking-wider text-text-muted">
                    <tr>
                      <th scope="col" className="px-4 py-2.5 font-medium">Código</th>
                      <th scope="col" className="px-4 py-2.5 text-right font-medium">Descuento</th>
                      <th scope="col" className="px-4 py-2.5 font-medium">Usos</th>
                      <th scope="col" className="px-4 py-2.5 font-medium">Estado</th>
                      <th scope="col" className="px-4 py-2.5 text-right font-medium">Acciones</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {promos.map((p) => {
                      const usage = p.max_uses ? Math.min(100, Math.round((p.uses / p.max_uses) * 100)) : 0;
                      return (
                        <tr key={p.id} className="transition-colors duration-150 hover:bg-surface-2">
                          <td className="px-4 py-3 font-mono text-text">{p.code}</td>
                          <td className="px-4 py-3 text-right tabular-nums text-text">
                            {p.discount_percent}%
                          </td>
                          <td className="px-4 py-3">
                            <span className="tabular-nums text-text">{p.uses}</span>
                            <span className="tabular-nums text-text-muted">
                              {" / "}
                              {p.max_uses ?? "sin límite"}
                            </span>
                            {p.max_uses ? (
                              <span className="mt-1.5 block h-1 w-28 overflow-hidden rounded-full bg-bg">
                                <span
                                  className={`block h-full rounded-full ${usage >= 90 ? "bg-warning" : "bg-accent"}`}
                                  style={{ width: `${usage}%` }}
                                />
                              </span>
                            ) : null}
                          </td>
                          <td className="px-4 py-3">
                            <Badge tone={p.active ? "success" : "neutral"}>
                              {p.active ? <CheckCircle2 size={12} /> : null}
                              {p.active ? "Activo" : "Inactivo"}
                            </Badge>
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex items-center justify-end gap-1">
                              <IconButton
                                label={p.active ? `Desactivar ${p.code}` : `Activar ${p.code}`}
                                onClick={() => togglePromo(p)}
                                disabled={!!togglingPromo[p.id]}
                              >
                                {togglingPromo[p.id] ? (
                                  <Loader2 size={15} className="animate-spin" />
                                ) : (
                                  <Power size={15} />
                                )}
                              </IconButton>
                              <IconButton
                                label={`Eliminar ${p.code}`}
                                onClick={() => setDeleteTarget(p)}
                                className="hover:bg-error/10 hover:text-error"
                              >
                                <Trash2 size={15} />
                              </IconButton>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </div>
      );
    }

    if (tab === "tickets") {
      return (
        <div className="space-y-4">
          <Card className="p-3">
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative min-w-[220px] flex-1">
                <Search
                  size={14}
                  className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-text-muted"
                />
                <input
                  type="search"
                  value={ticketQuery}
                  onChange={(e) => setTicketQuery(e.target.value)}
                  placeholder="Buscar por asunto o ID de usuario"
                  aria-label="Buscar tickets"
                  className={SEARCH_CLASS}
                />
              </div>
              <label className="sr-only" htmlFor="ticket-status-filter">
                Filtrar por estado
              </label>
              <select
                id="ticket-status-filter"
                value={ticketStatus}
                onChange={(e) => setTicketStatus(e.target.value as TicketStatusFilter)}
                className={SELECT_CLASS}
              >
                <option value="all">Todos los estados</option>
                <option value="open">Abiertos</option>
                <option value="answered">Respondidos</option>
                <option value="closed">Cerrados</option>
              </select>
              <label className="sr-only" htmlFor="ticket-sort">
                Ordenar tickets
              </label>
              <select
                id="ticket-sort"
                value={ticketSort}
                onChange={(e) => setTicketSort(e.target.value as TicketSort)}
                className={SELECT_CLASS}
              >
                <option value="newest">Más recientes</option>
                <option value="oldest">Más antiguos</option>
              </select>
              <span className="text-xs tabular-nums text-text-muted">
                {visibleTickets.length} de {tickets.length}
              </span>
              {filtersActive ? (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setTicketQuery("");
                    setTicketStatus("all");
                  }}
                >
                  <X size={14} />
                  Limpiar
                </Button>
              ) : null}
            </div>
          </Card>

          {tickets.length === 0 ? (
            <EmptyState
              icon={Inbox}
              title="No hay tickets"
              description="Cuando un usuario abra una conversación aparecerá aquí, con su historial completo."
            />
          ) : visibleTickets.length === 0 ? (
            <EmptyState
              icon={Search}
              title="Ningún ticket coincide con los filtros"
              description="Ajusta la búsqueda o el estado para volver a ver la cola completa."
              action={
                <Button
                  variant="secondary"
                  size="md"
                  onClick={() => {
                    setTicketQuery("");
                    setTicketStatus("all");
                  }}
                >
                  Limpiar filtros
                </Button>
              }
            />
          ) : (
            <div className="space-y-3">
              {visibleTickets.map((t) => {
                const open = openTicketId === t.id;
                const meta = statusMeta(t.status);
                return (
                  <Card key={t.id} flush className="overflow-hidden">
                    <button
                      type="button"
                      onClick={() => toggleTicketOpen(t.id)}
                      aria-expanded={open}
                      aria-controls={`ticket-body-${t.id}`}
                      className={`flex w-full items-center gap-3 px-4 py-3 text-left transition-colors duration-150 hover:bg-surface-2 ${FOCUS_RING}`}
                    >
                      <ChevronRight
                        size={16}
                        className={`shrink-0 text-text-muted transition-transform duration-150 ${open ? "rotate-90" : ""}`}
                      />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium text-text">{t.subject}</p>
                        <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-text-muted">
                          <span className="tabular-nums">{formatDate(t.created_at)}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono">
                            usuario {(t.user_id || "desconocido").slice(0, 8)}
                          </span>
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5">
                        <Badge tone={meta.tone}>{meta.label}</Badge>
                        <Badge tone={t.ai_enabled ? "accent" : "success"}>
                          {t.ai_enabled ? <Bot size={12} /> : <Headset size={12} />}
                          {t.ai_enabled ? "IA" : "Humano"}
                        </Badge>
                      </div>
                    </button>

                    {open ? (
                      <div
                        id={`ticket-body-${t.id}`}
                        className="space-y-4 border-t border-border bg-bg/40 p-4"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-xs font-semibold uppercase tracking-wider text-text-muted">
                              Conversación
                            </span>
                            {t.claimed_at ? (
                              <span className="text-xs tabular-nums text-text-muted">
                                Tomado el {formatDate(t.claimed_at)}
                              </span>
                            ) : null}
                          </div>
                          <div className="flex items-center gap-1">
                            <IconButton label="Copiar ID del ticket" onClick={() => copyTicketId(t.id)}>
                              <Copy size={15} />
                            </IconButton>
                            {t.ai_enabled ? (
                              <Button
                                variant="secondary"
                                size="sm"
                                onClick={() => claimTicket(t.id)}
                                disabled={!!claimingByTicket[t.id]}
                              >
                                {claimingByTicket[t.id] ? (
                                  <Loader2 size={14} className="animate-spin" />
                                ) : (
                                  <Headset size={14} />
                                )}
                                {claimingByTicket[t.id] ? "Tomando…" : "Tomar ticket"}
                              </Button>
                            ) : (
                              <Badge tone="success">
                                <CheckCircle2 size={12} />
                                Tomado por soporte humano
                              </Badge>
                            )}
                          </div>
                        </div>

                        <MessageThread
                          messages={messagesByTicket[t.id]}
                          loading={!!loadingMessages[t.id]}
                          emptyDescription="Este ticket todavía no tiene mensajes guardados."
                        />

                        <form
                          onSubmit={(e) => sendAdminReply(t.id, e)}
                          className="flex flex-wrap gap-2"
                        >
                          <label className="sr-only" htmlFor={`reply-${t.id}`}>
                            Responder como soporte
                          </label>
                          <input
                            id={`reply-${t.id}`}
                            value={replyByTicket[t.id] || ""}
                            onChange={(e) =>
                              setReplyByTicket((prev) => ({ ...prev, [t.id]: e.target.value }))
                            }
                            placeholder="Responder como soporte…"
                            maxLength={5000}
                            className={`${inputClass} min-w-[220px] flex-1`}
                          />
                          <Button
                            type="submit"
                            variant="primary"
                            size="md"
                            disabled={!!sendingByTicket[t.id] || !(replyByTicket[t.id] || "").trim()}
                          >
                            {sendingByTicket[t.id] ? (
                              <Loader2 size={14} className="animate-spin" />
                            ) : (
                              <Send size={14} />
                            )}
                            {sendingByTicket[t.id] ? "Enviando…" : "Enviar"}
                          </Button>
                        </form>

                        {t.ai_response ? (
                          <div className="rounded-fluent border border-border bg-surface-2 p-3">
                            <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-text-muted">
                              <Bot size={12} />
                              Última respuesta de NitroBot
                            </p>
                            <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-text">
                              {t.ai_response}
                            </p>
                          </div>
                        ) : null}

                        {t.ai_error_summary ? (
                          <div className="rounded-fluent border border-warning/30 bg-warning/10 p-3">
                            <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-warning">
                              <AlertTriangle size={12} />
                              Resumen técnico (solo admin)
                            </p>
                            <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-warning">
                              {t.ai_error_summary}
                            </p>
                          </div>
                        ) : null}
                      </div>
                    ) : null}
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      );
    }

    return (
      <div className="space-y-4">
        <Card className="flex flex-wrap items-center justify-between gap-3 p-3">
          <p className="text-xs text-text-muted">
            {stats.pendingAlerts} pendientes · {stats.resolvedAlerts} resueltas
          </p>
          <Button
            variant="ghost"
            size="sm"
            aria-pressed={showResolved}
            onClick={() => setShowResolved((prev) => !prev)}
          >
            <BellOff size={14} />
            {showResolved ? "Ocultar resueltas" : `Mostrar resueltas (${stats.resolvedAlerts})`}
          </Button>
        </Card>

        {alerts.length === 0 ? (
          <EmptyState
            icon={CheckCircle2}
            title="Sin alertas"
            description="NitroBot genera un aviso cuando detecta un posible fallo o cuando no puede procesar un ticket."
          />
        ) : visibleAlerts.length === 0 ? (
          <EmptyState
            icon={BellOff}
            title="Has resuelto todas las alertas"
            description="Sigue habiendo avisos guardados: muéstralos de nuevo para revisarlos."
            action={
              <Button variant="secondary" size="md" onClick={() => setShowResolved(true)}>
                <RotateCcw size={14} />
                Mostrar resueltas
              </Button>
            }
          />
        ) : (
          <div className="space-y-3">
            {visibleAlerts.map((a) => {
              const resolved = a.resolved;
              const busy = !!updatingAlerts[a.id];
              const alertTicketId = a.ticket_id;
              return (
                <Card key={a.id} className={resolved ? "opacity-70" : ""}>
                  <div className="flex items-start gap-3">
                    <span
                      className={`grid h-9 w-9 shrink-0 place-items-center rounded-fluent ${
                        resolved ? "bg-surface-2 text-text-muted" : "bg-warning/10 text-warning"
                      }`}
                    >
                      {resolved ? <CheckCircle2 size={17} /> : <AlertTriangle size={17} />}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-sm font-semibold text-text">{a.title}</h3>
                        <Badge tone={resolved ? "success" : "warning"}>
                          {resolved ? "Resuelta" : "Pendiente"}
                        </Badge>
                      </div>
                      <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-relaxed text-text-muted">
                        {a.message}
                      </p>
                      <div className="mt-3 flex flex-wrap items-center gap-2">
                        <span className="text-xs tabular-nums text-text-muted">
                          {formatDate(a.created_at)}
                        </span>
                        {alertTicketId ? (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => openTicketFromList(alertTicketId)}
                          >
                            <TicketIcon size={14} />
                            Ver ticket
                          </Button>
                        ) : null}
                      </div>
                    </div>
                    <IconButton
                      label={resolved ? "Marcar como pendiente" : "Marcar como resuelta"}
                      disabled={busy}
                      onClick={() => void setAlertResolved(a.id, !resolved)}
                    >
                      {busy ? (
                        <Loader2 size={15} className="animate-spin" />
                      ) : resolved ? (
                        <RotateCcw size={15} />
                      ) : (
                        <CheckCircle2 size={15} />
                      )}
                    </IconButton>
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </div>
    );
  };

  const activeTab = tabs.find((t) => t.id === tab) ?? tabs[0];

  return (
    <div className="grid gap-4 lg:grid-cols-[220px_1fr]">
      <Card flush className="h-max p-2 lg:sticky lg:top-20">
        <nav
          role="tablist"
          aria-label="Secciones del panel de administración"
          aria-orientation="vertical"
          className="flex gap-1 overflow-x-auto pb-1 [scrollbar-color:rgb(var(--nf-text-muted)/0.45)_transparent] [scrollbar-width:thin] lg:flex-col lg:overflow-x-visible lg:pb-0"
        >
          {tabs.map((t, index) => {
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                ref={(node) => {
                  tabRefs.current[index] = node;
                }}
                type="button"
                role="tab"
                id={`admin-tab-${t.id}`}
                aria-selected={active}
                aria-controls="admin-panel"
                tabIndex={active ? 0 : -1}
                onClick={() => setTab(t.id)}
                onKeyDown={(e) => onTabKeyDown(e, index)}
                className={`flex shrink-0 items-center justify-between gap-2 rounded-fluent px-3 py-2 text-sm font-medium transition-colors duration-150 lg:w-full ${FOCUS_RING} ${
                  active
                    ? "bg-accent/10 text-accent"
                    : "text-text-muted hover:bg-surface-2 hover:text-text"
                }`}
              >
                <span className="inline-flex items-center gap-2">
                  <t.icon size={15} />
                  {t.label}
                </span>
                {typeof t.badge === "number" ? (
                  <span
                    className={`rounded px-1.5 py-0.5 text-xs tabular-nums ${
                      active ? "bg-accent/10 text-accent" : "bg-surface-2 text-text-muted"
                    }`}
                  >
                    {t.badge}
                  </span>
                ) : null}
              </button>
            );
          })}
        </nav>
      </Card>

      <section
        role="tabpanel"
        id="admin-panel"
        aria-labelledby={`admin-tab-${tab}`}
        className="min-w-0 space-y-4"
      >
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold tracking-tight text-text">{activeTab.label}</h2>
            <p className="mt-0.5 text-sm text-text-muted">{TAB_DESCRIPTIONS[tab]}</p>
          </div>
          <div className="flex items-center gap-2">
            {lastUpdated ? (
              <span className="text-xs tabular-nums text-text-muted">
                Actualizado {formatRelative(lastUpdated.toISOString())}
              </span>
            ) : null}
            <Button variant="secondary" size="sm" onClick={() => fetchAll()} disabled={loading}>
              <RefreshCw size={14} className={loading ? "animate-spin" : undefined} />
              Actualizar
            </Button>
          </div>
        </div>

        {renderContent()}
      </section>

      <ConfirmDialog
        open={deleteTarget !== null}
        title={`Eliminar el código ${deleteTarget?.code ?? ""}`}
        description="Se borrará de forma permanente y dejará de estar disponible. Esta acción no se puede deshacer."
        confirmLabel="Eliminar código"
        loading={deletingPromo}
        onConfirm={confirmDeletePromo}
        onCancel={closeDeleteDialog}
      />
    </div>
  );
}
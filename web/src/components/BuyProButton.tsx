"use client";

import { useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { Sparkles, ShieldCheck, Tag } from "lucide-react";
import { createClient } from "@/lib/supabase-client";

export function BuyProButton({
  variant = "primary",
  className = ""
}: {
  variant?: "primary" | "ghost";
  className?: string;
}) {
  const [promo, setPromo] = useState("");
  const [showPromo, setShowPromo] = useState(false);
  const [loading, setLoading] = useState(false);
  const [accepted, setAccepted] = useState(false);

  const checkout = async () => {
    if (!accepted) {
      toast.error("Debes aceptar los terminos y la politica de privacidad para continuar");
      return;
    }
    setLoading(true);

    try {
      const supabase = createClient();
      const { data } = await supabase.auth.getUser();
      if (!data.user) {
        window.location.href = "/auth/login?next=/%23pricing";
        return;
      }
    } catch {
      window.location.href = "/auth/login?next=/%23pricing";
      return;
    }

    try {
      const res = await fetch("/api/stripe/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ promoCode: promo || null, termsAccepted: accepted })
      });

      if (res.status === 401) {
        window.location.href = "/auth/login?next=/%23pricing";
        return;
      }

      const body = await res.json();
      if (!res.ok) {
        toast.error(body.error || "No se pudo iniciar el checkout");
        setLoading(false);
        return;
      }

      window.location.href = body.url;
    } catch {
      toast.error("Error de red al iniciar el checkout");
      setLoading(false);
    }
  };

  const base =
    variant === "primary"
      ? "inline-flex items-center justify-center gap-2 rounded-md bg-[var(--color-accent)] px-5 py-3 text-sm font-medium text-white shadow-[0_10px_30px_rgba(0,120,212,0.4)] transition hover:bg-[var(--color-accent-hover)] disabled:opacity-60"
      : "inline-flex items-center justify-center gap-2 rounded-md border border-[var(--color-border)] bg-[var(--color-card)] px-5 py-3 text-sm font-medium text-white transition hover:border-[var(--color-border-strong)] disabled:opacity-60";

  return (
    <div className={`flex flex-col gap-3 ${className}`}>
      <label className="flex items-start gap-2 text-[11px] leading-relaxed text-[var(--color-text-muted)]">
        <input
          type="checkbox"
          checked={accepted}
          onChange={(e) => setAccepted(e.target.checked)}
          className="mt-0.5 h-3.5 w-3.5 flex-shrink-0 accent-[var(--color-accent)]"
          required
        />
        <span>
          He leido y acepto los{" "}
          <Link href="/legal/terminos" target="_blank" rel="noopener noreferrer" className="text-[var(--color-info)] underline">
            Terminos de uso
          </Link>{" "}
          y la{" "}
          <Link href="/legal/privacidad" target="_blank" rel="noopener noreferrer" className="text-[var(--color-info)] underline">
            Politica de privacidad
          </Link>
          . Solicito el acceso inmediato al plan Pro y reconozco que, una vez iniciado el
          servicio, pierdo el derecho de desistimiento de 14 dias.
        </span>
      </label>

      <button onClick={checkout} disabled={loading || !accepted} className={base}>
        <Sparkles size={16} />
        {loading ? "Redirigiendo..." : "Comprar plan Pro"}
      </button>

      {showPromo ? (
        <div className="flex gap-2">
          <input
            value={promo}
            onChange={(e) => setPromo(e.target.value.toUpperCase())}
            placeholder="CODIGO PROMO"
            className="w-full rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-2 text-sm text-white placeholder:text-[var(--color-text-dim)] focus:border-[var(--color-accent)] focus:outline-none"
          />
        </div>
      ) : (
        <button
          onClick={() => setShowPromo(true)}
          className="inline-flex items-center justify-center gap-1 text-xs text-[var(--color-text-muted)] hover:text-white"
          type="button"
        >
          <Tag size={12} />
          Tengo un codigo promocional
        </button>
      )}

      <p className="flex items-center justify-center gap-1.5 text-[11px] text-[var(--color-text-dim)]">
        <ShieldCheck size={12} />
        Pago seguro con Stripe. Cancelas cuando quieras.
      </p>
    </div>
  );
}

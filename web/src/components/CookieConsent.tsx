"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Check, ChevronDown, Cookie } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";

const STORAGE_KEY = "nitroflow-cookie-consent";
const PREFERENCES_EVENT = "nitroflow:cookie-preferences";

type StoredConsent = {
  necessary: true;
  analytics: boolean;
  date: string;
};

function readConsent(): StoredConsent | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredConsent>;
    if (parsed && parsed.necessary === true) {
      return {
        necessary: true,
        analytics: parsed.analytics === true,
        date: typeof parsed.date === "string" ? parsed.date : new Date().toISOString()
      };
    }
  } catch {
    // Ignore malformed storage and ask again.
  }
  return null;
}

export function CookieConsent() {
  const [visible, setVisible] = useState(false);
  const [entered, setEntered] = useState(false);
  const [customizing, setCustomizing] = useState(false);
  const [analytics, setAnalytics] = useState(false);
  const dialogRef = useRef<HTMLDivElement>(null);
  const customizeRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const stored = readConsent();
    setVisible(stored === null);
    if (stored) setAnalytics(stored.analytics);
    const openPreferences = () => {
      const current = readConsent();
      setAnalytics(current?.analytics ?? false);
      setCustomizing(false);
      setVisible(true);
    };
    window.addEventListener(PREFERENCES_EVENT, openPreferences);
    return () => window.removeEventListener(PREFERENCES_EVENT, openPreferences);
  }, []);

  // Gentle entrance; reduced-motion users get an instant, static card.
  useEffect(() => {
    if (!visible) {
      setEntered(false);
      return;
    }
    const frame = window.requestAnimationFrame(() => setEntered(true));
    return () => window.cancelAnimationFrame(frame);
  }, [visible]);

  // Move focus into the dialog so keyboard and screen-reader users land on it.
  useEffect(() => {
    if (!visible) return;
    if (customizing) customizeRef.current?.focus();
    else dialogRef.current?.focus();
  }, [visible, customizing]);

  const save = (choice: boolean) => {
    try {
      window.localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ necessary: true, analytics: choice, date: new Date().toISOString() })
      );
    } catch {
      // Storage may be blocked; the banner will simply show again next visit.
    }
    setVisible(false);
    setCustomizing(false);
  };

  if (!visible) return null;

  return (
    <div
      className={`fixed inset-x-4 bottom-4 z-50 mx-auto max-w-3xl transition-[opacity,transform] duration-200 motion-reduce:transition-none ${
        entered ? "translate-y-0 opacity-100" : "translate-y-2 opacity-0 motion-reduce:translate-y-0"
      }`}
    >
      <div
        ref={dialogRef}
        role="dialog"
        tabIndex={-1}
        aria-labelledby="cookie-consent-title"
        aria-describedby="cookie-consent-description"
        className="rounded-fluent-lg border border-border bg-surface p-4 shadow-fluent-lg focus:outline-none sm:p-5"
      >
        <div className="flex items-start gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-fluent bg-accent/10 text-accent">
            <Cookie size={18} aria-hidden="true" />
          </span>
          <div className="min-w-0 flex-1">
            <p id="cookie-consent-title" className="text-sm font-semibold text-text">
              Cookies y privacidad
            </p>
            <p
              id="cookie-consent-description"
              className="mt-1 text-xs leading-relaxed text-text-muted"
            >
              Usamos solo cookies técnicas necesarias para mantener tu sesión. No
              usamos cookies de analítica ni publicidad. Puedes aceptar todas o mantener solo las
              necesarias; tu elección se guarda durante 12 meses.{" "}
              <Link
                href="/legal/cookies"
                className="rounded-sm font-medium text-accent underline decoration-accent/40 underline-offset-2 transition-colors hover:decoration-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/50"
              >
                Más información
              </Link>
            </p>
          </div>
        </div>

        {customizing ? (
          <div
            ref={customizeRef}
            tabIndex={-1}
            className="mt-4 space-y-2 focus:outline-none"
          >
            <div className="flex items-start justify-between gap-3 rounded-fluent border border-border bg-bg p-3">
              <div className="min-w-0">
                <p className="text-xs font-semibold text-text">Necesarias</p>
                <p className="mt-0.5 text-xs leading-relaxed text-text-muted">
                  Imprescindibles para iniciar sesión y mantener tu sesión activa.
                </p>
              </div>
              <Badge tone="success" className="shrink-0">
                <Check size={12} aria-hidden="true" />
                Siempre activas
              </Badge>
            </div>
            <div className="flex items-start justify-between gap-3 rounded-fluent border border-border bg-bg p-3">
              <div className="min-w-0">
                <p className="text-xs font-semibold text-text">Analíticas</p>
                <p className="mt-0.5 text-xs leading-relaxed text-text-muted">
                  Ahora mismo no usamos ninguna. Si en el futuro incorporamos cookies de
                  analítica, solo se activarán con tu permiso.
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={analytics}
                aria-label="Permitir cookies de analítica"
                onClick={() => setAnalytics((value) => !value)}
                className={`relative mt-0.5 h-5 w-9 shrink-0 rounded-full border transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/50 ${
                  analytics ? "border-transparent bg-accent" : "border-border bg-surface-2"
                }`}
              >
                <span
                  className={`absolute left-0.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 rounded-full transition-transform duration-150 motion-reduce:transition-none ${
                    analytics ? "translate-x-4 bg-on-accent" : "translate-x-0 bg-text-muted"
                  }`}
                />
              </button>
            </div>
            <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:items-center sm:justify-between">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setCustomizing(false)}
              >
                Volver
              </Button>
              <div className="flex flex-col gap-2 sm:flex-row">
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => save(false)}
                  className="w-full sm:w-auto"
                >
                  Solo necesarias
                </Button>
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => save(analytics)}
                  className="w-full sm:w-auto"
                >
                  Guardar preferencias
                </Button>
              </div>
            </div>
          </div>
        ) : (
          <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setCustomizing(true)}
              className="justify-center sm:justify-start"
            >
              <ChevronDown size={14} aria-hidden="true" />
              Personalizar
            </Button>
            <div className="flex flex-col gap-2 sm:flex-row">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => save(false)}
                className="w-full sm:w-auto"
              >
                Solo necesarias
              </Button>
              <Button
                variant="primary"
                size="sm"
                onClick={() => save(true)}
                className="w-full sm:w-auto"
              >
                Aceptar todas
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export function CookiePreferencesButton({ className = "" }: { className?: string }) {
  return (
    <button
      type="button"
      onClick={() => window.dispatchEvent(new Event(PREFERENCES_EVENT))}
      className={`rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/50 ${className}`}
    >
      Preferencias de cookies
    </button>
  );
}

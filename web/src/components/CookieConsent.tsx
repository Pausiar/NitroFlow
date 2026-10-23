"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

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

  useEffect(() => {
    setVisible(readConsent() === null);
    const openPreferences = () => setVisible(true);
    window.addEventListener(PREFERENCES_EVENT, openPreferences);
    return () => window.removeEventListener(PREFERENCES_EVENT, openPreferences);
  }, []);

  const save = (analytics: boolean) => {
    try {
      window.localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ necessary: true, analytics, date: new Date().toISOString() })
      );
    } catch {
      // Storage may be blocked; the banner will simply show again next visit.
    }
    setVisible(false);
  };

  if (!visible) return null;

  return (
    <div
      role="dialog"
      aria-labelledby="cookie-consent-title"
      className="fixed inset-x-4 bottom-4 z-50 mx-auto max-w-3xl rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-4 shadow-[0_18px_50px_rgba(0,0,0,0.55)] sm:p-5"
    >
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
        <div className="flex-1">
          <p id="cookie-consent-title" className="text-sm font-semibold text-white">
            Cookies y privacidad
          </p>
          <p className="mt-1 text-xs leading-relaxed text-[var(--color-text-muted)]">
            Usamos solo cookies técnicas necesarias para mantener tu sesión y procesar pagos. No
            usamos cookies de analítica ni publicidad. Puedes aceptar todas o mantener solo las
            necesarias; tu elección se guarda durante 12 meses.{" "}
            <Link href="/legal/cookies" className="text-[var(--color-info)] underline">
              Más información
            </Link>
          </p>
        </div>
        <div className="flex flex-shrink-0 flex-wrap gap-2">
          <button
            type="button"
            onClick={() => save(false)}
            className="rounded-md border border-[var(--color-border)] bg-[var(--color-card)] px-4 py-2 text-xs font-medium text-white transition hover:border-[var(--color-border-strong)]"
          >
            Solo necesarias
          </button>
          <button
            type="button"
            onClick={() => save(true)}
            className="rounded-md bg-[var(--color-accent)] px-4 py-2 text-xs font-medium text-white transition hover:bg-[var(--color-accent-hover)]"
          >
            Aceptar todas
          </button>
        </div>
      </div>
    </div>
  );
}

export function CookiePreferencesButton({ className = "" }: { className?: string }) {
  return (
    <button
      type="button"
      onClick={() => window.dispatchEvent(new Event(PREFERENCES_EVENT))}
      className={className}
    >
      Preferencias de cookies
    </button>
  );
}

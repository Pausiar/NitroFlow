import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  History,
  KeyRound,
  LifeBuoy,
  MonitorSmartphone,
  Settings2,
  ShieldCheck
} from "lucide-react";
import { Logo } from "@/components/Logo";
import { GoogleLoginButton } from "@/components/GoogleLoginButton";
import { Card } from "@/components/ui/Card";
import { getMissingSupabasePublicEnv } from "@/lib/public-env";
import { legalLinks } from "@/lib/legal";

export const dynamic = "force-dynamic";

type LoginPageProps = {
  searchParams: Promise<{ next?: string; error?: string }>;
};

const getSafeNextPath = (next?: string) => {
  if (!next || !next.startsWith("/") || next.startsWith("//")) {
    return "/dashboard";
  }
  return next;
};

const getAuthErrorMessage = (error?: string) => {
  if (error === "supabase_config") {
    return "Supabase no está configurado. Define las variables públicas antes de habilitar el login.";
  }
  if (error === "supabase_unavailable") {
    return "No podemos conectar con Supabase ahora mismo. Si el proyecto estaba pausado, reanudalo y vuelve a intentarlo.";
  }
  if (error === "auth") {
    return "Google no pudo completar el inicio de sesión. Revisa las URL de redirección autorizadas.";
  }
  return null;
};

const accountPerks = [
  {
    icon: LifeBuoy,
    title: "Soporte con NitroBot",
    detail: "Abre un ticket y recibe una primera respuesta de la IA en segundos."
  },
  {
    icon: History,
    title: "Historial siempre a mano",
    detail: "Consulta el estado de cada ticket y las respuestas del equipo."
  },
  {
    icon: MonitorSmartphone,
    title: "Cuenta opcional",
    detail: "La app de escritorio funciona sin cuenta; vincúlala si quieres llevar tu soporte desde el panel."
  }
];

const focusRing = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/50";

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const params = await searchParams;
  const next = getSafeNextPath(params.next);
  const missingSupabaseEnv = getMissingSupabasePublicEnv();
  const authError = getAuthErrorMessage(params.error);
  const loginDisabled = missingSupabaseEnv.length > 0;

  return (
    <main className="grid min-h-screen place-items-center px-4 py-10 sm:px-6">
      <div className="w-full max-w-4xl">
        <Link
          href="/"
          className={`mb-4 inline-flex items-center gap-1.5 rounded-fluent px-2 py-1 text-sm text-text-muted transition-colors duration-150 hover:text-text ${focusRing}`}
        >
          <ArrowLeft size={14} aria-hidden="true" />
          Volver a NitroFlow
        </Link>

        <Card flush className="grid overflow-hidden md:grid-cols-2">
          <section
            aria-labelledby="login-title"
            className="p-6 sm:p-8 md:order-2 md:border-l md:border-border"
          >
            <div className="flex items-center gap-2.5">
              <Logo size={28} />
              <span className="text-sm font-semibold tracking-tight text-text">NitroFlow</span>
            </div>

            <h1 id="login-title" className="mt-6 text-xl font-semibold tracking-tight text-text">
              Inicia sesión
            </h1>
            <p className="mt-1.5 text-sm leading-relaxed text-text-muted">
              Entra con tu cuenta de Google para abrir tu panel, tu historial de soporte y la app
              de escritorio.
            </p>

            {authError ? (
              <div
                role="alert"
                className="mt-5 flex gap-2.5 rounded-fluent border border-warning/30 bg-warning/10 p-3"
              >
                <AlertTriangle
                  size={16}
                  className="mt-0.5 shrink-0 text-warning"
                  aria-hidden="true"
                />
                <p className="text-sm leading-relaxed text-warning">{authError}</p>
              </div>
            ) : null}

            {loginDisabled ? (
              <div className="mt-4 rounded-fluent border border-border bg-surface-2 p-3">
                <p className="flex items-center gap-2 text-sm font-medium text-text">
                  <Settings2 size={14} className="text-text-muted" aria-hidden="true" />
                  Configuración pendiente
                </p>
                <p className="mt-1.5 text-xs leading-relaxed text-text-muted">
                  Faltan variables: {missingSupabaseEnv.join(", ")}. Configúralas en Vercel o en
                  desarrollo local para activar Google OAuth.
                </p>
              </div>
            ) : null}

            <div className="mt-6">
              <GoogleLoginButton next={next} disabled={loginDisabled} />
              {next !== "/dashboard" ? (
                <p className="mt-3 flex items-start gap-1.5 text-xs leading-relaxed text-text-muted">
                  <ArrowRight size={13} className="mt-0.5 shrink-0" aria-hidden="true" />
                  <span>
                    Al terminar volverás a{" "}
                    <code className="break-all rounded bg-surface-2 px-1 py-0.5 font-mono text-[11px] text-text">
                      {next}
                    </code>
                  </span>
                </p>
              ) : null}
            </div>

            <ul className="mt-6 space-y-2.5 border-t border-border pt-5 text-xs leading-relaxed text-text-muted">
              <li className="flex items-start gap-2">
                <ShieldCheck size={14} className="mt-0.5 shrink-0 text-success" aria-hidden="true" />
                Tu sesión se gestiona de forma segura con Supabase Auth.
              </li>
              <li className="flex items-start gap-2">
                <KeyRound size={14} className="mt-0.5 shrink-0 text-accent" aria-hidden="true" />
                Solo Google. Sin contrasenas que recordar ni que filtrar.
              </li>
            </ul>
          </section>

          <aside className="border-t border-border bg-surface-2 p-6 sm:p-8 md:order-1 md:border-t-0">
            <p className="text-xs font-semibold uppercase tracking-wider text-accent">Tu cuenta</p>
            <h2 className="mt-2.5 text-base font-semibold tracking-tight text-text">
              Un acceso para todo NitroFlow
            </h2>
            <p className="mt-1.5 text-sm leading-relaxed text-text-muted">
              La web y la aplicacion de Windows comparten la misma cuenta, sin registros
              adicionales.
            </p>

            <ul className="mt-6 space-y-4">
              {accountPerks.map(({ icon: Icon, title, detail }) => (
                <li key={title} className="flex gap-3">
                  <span className="grid h-8 w-8 shrink-0 place-items-center rounded-fluent bg-accent/10 text-accent">
                    <Icon size={15} aria-hidden="true" />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-sm font-medium text-text">{title}</span>
                    <span className="mt-0.5 block text-xs leading-relaxed text-text-muted">
                      {detail}
                    </span>
                  </span>
                </li>
              ))}
            </ul>

            <p className="mt-6 border-t border-border pt-4 text-xs leading-relaxed text-text-muted">
              Todas las funciones incluidas. Sin planes, cuotas ni pagos.
            </p>
          </aside>
        </Card>

        <p className="mt-5 text-center text-xs text-text-muted">
          Al continuar aceptas el uso responsable del servicio.
        </p>
        <nav
          aria-label="Información legal"
          className="mt-2 flex flex-wrap items-center justify-center gap-x-1 gap-y-1"
        >
          {legalLinks.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className={`rounded px-2 py-1 text-xs text-text-muted underline-offset-2 transition-colors duration-150 hover:text-text hover:underline ${focusRing}`}
            >
              {link.label}
            </Link>
          ))}
        </nav>
      </div>
    </main>
  );
}

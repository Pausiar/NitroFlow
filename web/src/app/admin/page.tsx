import { redirect } from "next/navigation";
import Link from "next/link";
import { LayoutDashboard, Settings2, ShieldAlert, ShieldCheck } from "lucide-react";
import { createClient } from "@/lib/supabase-server";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { AdminPanel } from "@/components/AdminPanel";
import { Badge } from "@/components/ui/Badge";
import { buttonClass } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  let isAdmin = false;
  let isSignedIn = false;
  let configError: string | null = null;

  try {
    const supabase = await createClient();
    const { data } = await supabase.auth.getUser();
    isSignedIn = Boolean(data.user);

    if (data.user) {
      const { data: profile } = await supabase
        .from("profiles")
        .select("role")
        .eq("id", data.user.id)
        .maybeSingle();
      isAdmin = profile?.role === "admin";
    }
  } catch (err) {
    configError = err instanceof Error ? err.message : "Error de configuración";
  }

  // redirect() throws a control-flow error: keep it outside the try/catch so Next
  // can actually navigate instead of rendering it as a configuration failure.
  if (!configError && !isSignedIn) {
    redirect("/auth/login?next=/admin");
  }

  if (configError) {
    return (
      <>
        <SiteHeader />
        <main className="mx-auto max-w-3xl px-4 py-16 sm:px-6">
          <EmptyState
            icon={Settings2}
            title="Admin no disponible"
            description={configError}
            action={
              <Link href="/dashboard" className={buttonClass("secondary", "md")}>
                <LayoutDashboard size={14} />
                Volver a mi panel
              </Link>
            }
          />
          <Card className="mt-4 p-4">
            <p className="text-xs font-semibold uppercase tracking-wider text-text-muted">
              Configuración pendiente
            </p>
            <p className="mt-2 text-sm text-text-muted">
              Comprueba las variables <code className="font-mono text-text">NEXT_PUBLIC_SUPABASE_URL</code>{" "}
              y <code className="font-mono text-text">NEXT_PUBLIC_SUPABASE_ANON_KEY</code> en el
              entorno de despliegue. Sin ellas no se puede verificar el rol de administrador.
            </p>
          </Card>
        </main>
        <SiteFooter />
      </>
    );
  }

  if (!isAdmin) {
    return (
      <>
        <SiteHeader />
        <main className="mx-auto max-w-3xl px-4 py-16 sm:px-6">
          <EmptyState
            icon={ShieldAlert}
            title="Acceso restringido"
            description="Esta página es solo para administradores. Tu cuenta tiene el rol de usuario, así que el panel de operaciones no está disponible."
            action={
              <Link href="/dashboard" className={buttonClass("secondary", "md")}>
                <LayoutDashboard size={14} />
                Ir a mi panel
              </Link>
            }
          />
        </main>
        <SiteFooter />
      </>
    );
  }

  return (
    <>
      <SiteHeader />
      <main className="mx-auto min-h-[70vh] max-w-7xl px-4 py-10 sm:px-6">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className="grid h-11 w-11 place-items-center rounded-fluent bg-warning/10 text-warning">
              <ShieldCheck size={20} />
            </span>
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-text-muted">
                Panel de administración
              </p>
              <h1 className="mt-0.5 text-2xl font-semibold tracking-tight text-text">Operaciones</h1>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="warning">
              <ShieldCheck size={12} />
              Solo administradores
            </Badge>
            <Link href="/dashboard" className={buttonClass("secondary", "sm")}>
              <LayoutDashboard size={14} />
              Mi panel
            </Link>
          </div>
        </div>
        <p className="mb-6 max-w-2xl text-sm leading-relaxed text-text-muted">
          Cola de soporte, avisos del asistente y códigos internos en un solo lugar. Los cambios se
          aplican sobre los mismos datos que ve el usuario en su página de soporte.
        </p>
        <AdminPanel />
      </main>
      <SiteFooter />
    </>
  );
}
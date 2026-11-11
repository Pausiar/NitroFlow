import Link from "next/link";
import type { Metadata } from "next";
import {
  ArrowRight,
  Bot,
  Headset,
  LayoutDashboard,
  LifeBuoy,
  Mail,
  MessageSquare,
  ShieldCheck
} from "lucide-react";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { SupportClient } from "@/components/SupportClient";
import { buttonClass } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { legalConfig } from "@/lib/legal";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Soporte | NitroFlow",
  description:
    "Abre un ticket de soporte para NitroFlow: NitroBot responde al instante y el equipo humano revisa los casos complejos."
};

const steps = [
  {
    icon: MessageSquare,
    title: "Cuéntanos el problema",
    body: "Indica el módulo que falla, tu versión de Windows y los pasos para reproducirlo."
  },
  {
    icon: Bot,
    title: "NitroBot responde al instante",
    body: "El asistente analiza el ticket y te propone una solución en segundos."
  },
  {
    icon: Headset,
    title: "Un técnico toma el caso",
    body: "Si hace falta, una persona del equipo sigue la conversación contigo."
  }
];

export default function SupportPage() {
  return (
    <>
      <SiteHeader />
      <main className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
        <div className="mb-8 flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
          <div className="max-w-2xl">
            <p className="inline-flex items-center gap-2 rounded-fluent bg-accent/10 px-2.5 py-1 text-xs font-medium text-accent">
              <LifeBuoy size={14} />
              Centro de soporte
            </p>
            <h1 className="mt-3 text-3xl font-semibold tracking-tight text-text sm:text-4xl">
              ¿Cómo podemos ayudarte?
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-text-muted sm:text-base">
              Abre un ticket y <strong className="font-semibold text-text">NitroBot</strong> te
              responderá en segundos. Si el caso es complejo, una persona del equipo lo revisará
              contigo.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Link href="/dashboard" className={buttonClass("secondary", "md")}>
              <LayoutDashboard size={14} />
              Mi panel
            </Link>
            <a href={`mailto:${legalConfig.email}`} className={buttonClass("ghost", "md")}>
              <Mail size={14} />
              Escribir al equipo
            </a>
          </div>
        </div>

        <ol className="mb-6 grid gap-3 sm:grid-cols-3">
          {steps.map((step, index) => (
            <li key={step.title}>
              <Card className="h-full p-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="grid h-8 w-8 place-items-center rounded-fluent bg-accent/10 text-accent">
                    <step.icon size={16} />
                  </span>
                  <span className="font-mono text-xs tabular-nums text-text-muted">
                    {String(index + 1).padStart(2, "0")}
                  </span>
                </div>
                <h2 className="mt-3 text-sm font-semibold text-text">{step.title}</h2>
                <p className="mt-1 text-xs leading-relaxed text-text-muted">{step.body}</p>
              </Card>
            </li>
          ))}
        </ol>

        <SupportClient />

        <Card className="mt-4 flex flex-wrap items-center justify-between gap-3 p-4">
          <p className="flex items-start gap-2 text-sm text-text-muted">
            <ShieldCheck size={16} className="mt-0.5 shrink-0 text-success" />
            Tus tickets y mensajes solo son visibles para tu cuenta y para el equipo de soporte de
            NitroFlow.
          </p>
          <Link href="/legal/privacidad" className={buttonClass("ghost", "sm")}>
            Política de privacidad
            <ArrowRight size={14} />
          </Link>
        </Card>
      </main>
      <SiteFooter />
    </>
  );
}
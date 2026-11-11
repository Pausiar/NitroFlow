/**
 * Legal identification data (LSSI-CE art. 10 / GDPR art. 13).
 *
 * Fill these NEXT_PUBLIC_LEGAL_* variables in the hosting environment with the
 * real company/person data before going live. The fallbacks are intentionally
 * explicit so an incomplete deployment is visible instead of silently
 * publishing false information.
 */
const value = (raw: string | undefined, fallback: string) => {
  const trimmed = (raw ?? "").trim();
  return trimmed.length > 0 ? trimmed : fallback;
};

export const legalConfig = {
  productName: "NitroFlow",
  companyName: value(process.env.NEXT_PUBLIC_LEGAL_NAME, "Titular pendiente de configurar"),
  taxId: value(process.env.NEXT_PUBLIC_LEGAL_NIF, "NIF pendiente de configurar"),
  address: value(process.env.NEXT_PUBLIC_LEGAL_ADDRESS, "Domicilio pendiente de configurar"),
  email: value(process.env.NEXT_PUBLIC_LEGAL_EMAIL, "soporte@nitroflow.app"),
  registry: process.env.NEXT_PUBLIC_LEGAL_REGISTRY?.trim() || "",
  updatedAt: "11 de noviembre de 2026"
} as const;

export const legalLinks = [
  { href: "/legal/aviso-legal", label: "Aviso legal" },
  { href: "/legal/privacidad", label: "Privacidad" },
  { href: "/legal/terminos", label: "Términos" },
  { href: "/legal/cookies", label: "Cookies" }
] as const;


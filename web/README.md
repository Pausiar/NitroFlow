# NitroFlow Web

Landing, soporte y panel de cuentas de NitroFlow. La app de escritorio es gratuita y no necesita cuenta; la cuenta web es opcional y sirve para soporte y para vincular la app.

- Next.js (Vercel)
- Supabase (base de datos + Google OAuth)
- Proveedor de IA server-side para los tickets de soporte
- Stripe se conserva solo para compras históricas anteriores al paso a gratuito

## 1. Instalación

```bash
cd web
npm install
cp .env.example .env.local
npm run dev
```

## 2. Variables de entorno

Completa `.env.local` y configura los mismos valores en Vercel:

- `NEXT_PUBLIC_APP_URL` (ej: `http://localhost:3000` en local o tu dominio público en producción)
- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY` o `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
- `SUPABASE_SERVICE_ROLE_KEY`
- `AI_PROVIDER_BASE_URL`
- `AI_PROVIDER_API_KEY`
- `AI_PROVIDER_MODEL` (por defecto `nvidia/nemotron-3.5-lightning-30b-a3b`; consulta los IDs vigentes con `curl https://integrate.api.nvidia.com/v1/models`)
- `GOOGLE_CLIENT_ID`
- `DESKTOP_AUTH_SECRET` (secreto HMAC de los tokens de escritorio; si se deja vacío, `src/lib/desktop-token.ts` reutiliza `SUPABASE_SERVICE_ROLE_KEY`, lo que mezcla una credencial de alto privilegio con la firma de tokens — define un valor propio)
- `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` (solo si se mantiene el flujo histórico de compras)

Identificación legal (obligatoria antes de publicar):

- `NEXT_PUBLIC_LEGAL_NAME` (nombre o razón social del titular)
- `NEXT_PUBLIC_LEGAL_NIF`
- `NEXT_PUBLIC_LEGAL_ADDRESS` (domicilio fiscal)
- `NEXT_PUBLIC_LEGAL_EMAIL` (correo de contacto y privacidad)
- `NEXT_PUBLIC_LEGAL_REGISTRY` (datos registrales, si aplica)

## 3. Supabase

1. Ejecuta `supabase/schema.sql` en el SQL editor.
2. En Authentication > Providers habilita **Google**.
3. Añade la redirect URL `http://localhost:3000/api/auth/callback` y la de tu dominio en producción.
4. Asigna rol admin en `profiles` para usuarios administradores.
5. Mantén RLS habilitado y usa la service role key solo en rutas server-side.

## 4. Rutas clave

- Landing: `/`
- Login Google: `/auth/login`
- Dashboard de usuario: `/dashboard`
- Soporte/tickets: `/support`
- Admin: `/admin`
- Legal: `/legal/aviso-legal`, `/legal/privacidad`, `/legal/terminos`, `/legal/cookies`
- API de tickets: `/api/tickets`
- Webhook Stripe (compras históricas): `/api/stripe/webhook`

## 5. Escritorio y cuenta

La app de escritorio funciona sin cuenta y todas sus funciones están incluidas. El token de escritorio solo se usa para vincular la cuenta al panel web y abrir soporte. La IA de soporte se configura solo con variables de entorno server-side (`src/lib/nim.ts`).

## 6. Comprobaciones

```bash
npm run type-check
npm test
npm run build
```

Deploy recomendado: Vercel (root directory = `web`).

## 7. Cumplimiento legal

Antes de publicar, completa las variables `NEXT_PUBLIC_LEGAL_*`. El sitio incluye las páginas legales, banner de cookies (solo cookies técnicas) y botón «Preferencias de cookies» en el pie. Los textos son una base técnica; conviene que un abogado los revise antes de operar comercialmente.

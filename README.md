# kora.ai

App web y mobile para estudiar con ayuda de agentes de IA: resúmenes de PDFs, documentos y videos, organización por materias y temas, chat entre alumnos y profesores, y aulas donde universidades y profesores publican contenido.

## Stack

| Parte | Tecnología |
| --- | --- |
| Monorepo | [pnpm](https://pnpm.io) workspaces + [Turborepo](https://turborepo.com) |
| Web | [Next.js](https://nextjs.org) 16 (App Router) + Tailwind CSS |
| Mobile | [Expo](https://expo.dev) SDK 58 + Expo Router (iOS, Android) |
| Backend | [Supabase](https://supabase.com): Postgres, Auth, Storage y Realtime |
| Lenguaje | TypeScript en todo el repo |

## Estructura

```
apps/
  web/            Next.js (src/app, src/lib/supabase)
  mobile/         Expo (src/app, src/lib/supabase.ts)
  worker/         Worker de IA: extrae texto de PDFs y genera resúmenes
packages/
  ai/             Extracción de PDFs, fragmentos y resúmenes (Gemini o Claude)
  shared/         Tipos y constantes de dominio compartidos
  supabase/       Cliente tipado y tipos generados de la base
supabase/
  config.jsonc    Configuración del entorno local
  migrations/     Esquema SQL versionado (tablas, RLS, storage, realtime)
```

## Modelo de datos inicial

Migración en `supabase/migrations/20261214000000_init.sql`:

- `profiles`: un perfil por usuario de Auth, con `account_type` (alumno, profesor, autodidacta, staff de institución). Se crea solo al registrarse.
- `institutions`, `institution_members` e `invitations`: universidades con sus roles e invitaciones por email.
- `classrooms` y `classroom_members`: aulas privadas, de institución o públicas, con roles `teacher`, `assistant` y `student`.
- `subjects` y `topics`: materias y temas, personales o de un aula.
- `materials`, `material_chunks` y `ai_outputs`: archivos y links, su texto en fragmentos con embeddings (pgvector) y lo que generan los agentes (resúmenes, puntos clave, flashcards, quizzes).
- `conversations`, `conversation_members` y `messages`: chats directos, de aula y con el tutor de IA, publicados en Realtime.
- Funciones RPC: `join_classroom(code)`, `accept_invitation(token)` y `start_direct_conversation(user)`.
- Buckets de Storage `materials` (privado) y `avatars`.

Todas las tablas de `public` tienen Row Level Security; las funciones auxiliares viven en el esquema `private`, que la API no expone.

Al registrar un usuario, el cliente tiene que mandar `full_name` y `account_type` en `options.data` de `supabase.auth.signUp` (tipo `SignUpMetadata` en `@kora/shared`).

## Cómo arrancar

Requisitos: Node 22+, pnpm 10 (`corepack enable`), y Docker para Supabase local.

```bash
pnpm install

# Supabase local (Postgres, Auth, Storage, Realtime)
pnpm db:start        # imprime la API URL y la anon key

# Variables de entorno
cp apps/web/.env.example apps/web/.env.local
cp apps/mobile/.env.example apps/mobile/.env.local
# completá la anon key en ambos archivos

pnpm dev:web         # http://localhost:3000
pnpm dev:mobile      # abre Expo; escaneá el QR con Expo Go
```

### Resúmenes de PDFs con IA

El worker (`apps/worker`) toma los pedidos de resumen de la cola, extrae el texto del PDF y llama al modelo de IA. Por defecto usa **Gemini** con el plan gratis de Google AI Studio.

1. Entrá a [Google AI Studio](https://aistudio.google.com/apikey) con tu cuenta de Google y tocá **Create API key**. No pide tarjeta.
2. Copiá el archivo de ejemplo y completá las claves:

```bash
cp apps/worker/.env.example apps/worker/.env
# GEMINI_API_KEY: la clave del paso 1
# SUPABASE_SECRET_KEY: la "Secret key" de `supabase status`
pnpm dev:worker
```

En el plan gratis Google puede usar el contenido de los pedidos para mejorar sus productos, y hay un límite de pedidos por minuto y por día (se ve en AI Studio). Antes de abrirlo a alumnos reales conviene activar la facturación en AI Studio (y poner `GEMINI_PAID=true`) o pasar a Claude con `KORA_AI_PROVIDER=claude` y `ANTHROPIC_API_KEY`.

Flujo: en `/temas/<id>` el alumno sube un PDF → se guarda en el bucket `materials` y se llama a `request_material_summary` → el worker lo toma con `claim_ai_job`, guarda el texto en `material_chunks` y el resumen en `ai_outputs` (con tokens y costo) → la página se actualiza por Realtime. Si el mismo archivo ya se resumió con el mismo modelo, se reutiliza sin llamar a la API. Los PDFs escaneados se mandan enteros al modelo, que los lee con visión. Si el proveedor responde con error (por ejemplo, por límite de pedidos), el trabajo se reintenta hasta 3 veces con espera creciente.

| Variable | Valores |
| --- | --- |
| `KORA_AI_PROVIDER` | `gemini` (por defecto) o `claude` |
| `KORA_AI_MODEL` | Opcional. Por defecto `gemini-3.5-flash` o `claude-opus-5-5` |
| `GEMINI_PAID` | `true` si la clave de Gemini tiene facturación (registra el costo real) |
| `WORKER_CONCURRENCY` | Trabajos en paralelo, por defecto 1 |

La lógica de extracción, proveedores y resumen está en `packages/ai`.

### Consultas con IA (tutor por materia)

En `/consultas` cada persona le pregunta a kora sobre los PDFs de una materia (o de un tema) y la respuesta cita la página de donde sale cada dato.

- Los fragmentos de cada PDF (`material_chunks`) se guardan al resumir. Los embeddings (`gemini-embedding-2`, 1536 dimensiones, plan gratis) los completa el worker cuando no hay resúmenes en cola, y la web los que falten al abrir o usar una consulta.
- Búsqueda híbrida en SQL (`match_material_chunks`): significado (pgvector) + palabras (`tsvector` en español), con RLS.
- Respuesta en streaming con Gemini (`packages/ai/src/tutor.ts`, mismos modelos de respaldo que los resúmenes). Si los apuntes no alcanzan, lo dice y ofrece buscar en toda la materia o explicarlo igual.
- API: `POST /api/consultas` (stream NDJSON) y `POST /api/consultas/preparar` (estado de los PDFs). Necesita `SUPABASE_SECRET_KEY` y `GEMINI_API_KEY` en el servidor. Límite: 60 preguntas por hora por persona.

## Poner online

Web en Vercel, base en Supabase y worker en GitHub Actions, todo en planes gratis y configurable solo desde el navegador: ver [docs/deploy.md](docs/deploy.md).

## Scripts

| Comando | Qué hace |
| --- | --- |
| `pnpm dev` | Levanta todas las apps |
| `pnpm build` | Build de producción |
| `pnpm lint` | ESLint en web y mobile |
| `pnpm typecheck` | TypeScript en todo el monorepo |
| `pnpm test` | Tests (la prueba de punta a punta del worker corre si hay `SUPABASE_URL`, `SUPABASE_SECRET_KEY` y `SUPABASE_ANON_KEY` de un Supabase local) |
| `pnpm dev:worker` | Worker de resúmenes |
| `pnpm db:start` / `db:stop` | Prende o apaga Supabase local |
| `pnpm db:reset` | Recrea la base aplicando todas las migraciones |
| `pnpm db:types` | Regenera `packages/supabase/src/database.types.ts` |

Para cambiar el esquema: `pnpm supabase migration new <nombre>`, escribí el SQL, corré `pnpm db:reset` y después `pnpm db:types`.

Para agregar dependencias a mobile usá `npx expo install <paquete>` dentro de `apps/mobile`, así toma versiones compatibles con el SDK.

## CI

GitHub Actions corre en cada PR y en `main`: lint, typecheck y build del monorepo, aplica las migraciones sobre un Postgres de Supabase y verifica que `database.types.ts` esté al día con el esquema.

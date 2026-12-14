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
packages/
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

## Scripts

| Comando | Qué hace |
| --- | --- |
| `pnpm dev` | Levanta todas las apps |
| `pnpm build` | Build de producción |
| `pnpm lint` | ESLint en web y mobile |
| `pnpm typecheck` | TypeScript en todo el monorepo |
| `pnpm db:start` / `db:stop` | Prende o apaga Supabase local |
| `pnpm db:reset` | Recrea la base aplicando todas las migraciones |
| `pnpm db:types` | Regenera `packages/supabase/src/database.types.ts` |

Para cambiar el esquema: `pnpm supabase migration new <nombre>`, escribí el SQL, corré `pnpm db:reset` y después `pnpm db:types`.

Para agregar dependencias a mobile usá `npx expo install <paquete>` dentro de `apps/mobile`, así toma versiones compatibles con el SDK.

## CI

GitHub Actions corre en cada PR y en `main`: lint, typecheck y build del monorepo, aplica las migraciones sobre un Postgres de Supabase y verifica que `database.types.ts` esté al día con el esquema.

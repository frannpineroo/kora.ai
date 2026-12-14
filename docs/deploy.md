# Poner kora.ai online (gratis, solo con el navegador)

No hace falta instalar nada ni clonar el repo. Todo se hace con clics en cuatro sitios web, y las claves se cargan en los paneles de secretos de cada servicio. **Nunca pegues una clave en un chat, un issue o un archivo del repo.**

| Parte | Dónde corre | Costo |
| --- | --- | --- |
| Base de datos, login y archivos | [Supabase](https://supabase.com) (plan Free) | Gratis |
| Web (`apps/web`) | [Vercel](https://vercel.com) (plan Hobby) | Gratis |
| Worker de resúmenes (`apps/worker`) | GitHub Actions, cada 5 minutos (`.github/workflows/worker.yml`) | Gratis (el repo es público) |
| IA | Gemini, plan gratis de [Google AI Studio](https://aistudio.google.com/apikey) | Gratis |
| Migraciones de la base | GitHub Actions (`.github/workflows/deploy-db.yml`) | Gratis |

Tiempo estimado: 30 a 45 minutos la primera vez.

Tené a mano un gestor de contraseñas (o el de tu navegador) para ir guardando las claves que vas generando, porque algunas se muestran una sola vez.

---

## Paso 1. Dejar `main` como rama por defecto del repo

GitHub solo corre las tareas programadas (el worker) en la rama por defecto.

1. Entrá a https://github.com/frannpineroo/kora.ai/settings
2. En **Default branch**, tocá el ícono de flechas ⇄ al lado del nombre de la rama.
3. Elegí **main**, tocá **Update** y confirmá.

## Paso 2. Crear el proyecto en Supabase

1. Entrá a https://supabase.com/dashboard y tocá **Sign in with GitHub**.
2. Tocá **New project**.
   - **Name**: `kora`
   - **Database Password**: tocá **Generate a password** y guardala en tu gestor de contraseñas. La vas a necesitar en el paso 4.
   - **Region**: la más cercana a tus usuarios (por ejemplo, *South America (São Paulo)*).
   - Plan: **Free**.
3. Tocá **Create new project** y esperá un par de minutos a que termine.

Anotá estos datos (los vas a copiar a otros paneles):

| Dato | Dónde está en Supabase |
| --- | --- |
| **Project ID** (20 letras) | Project Settings → General → Project ID |
| **Project URL** (`https://<id>.supabase.co`) | Botón **Connect** arriba, o Project Settings → Data API |
| **Publishable key** (`sb_publishable_...`) | Project Settings → API Keys |
| **Secret key** (`sb_secret_...`) | Project Settings → API Keys → tocá el ojo para verla. Es secreta: solo va en GitHub, nunca en Vercel |
| **Access token** | Tu avatar (arriba a la derecha) → **Account preferences** → **Access Tokens** → **Generate new token**, nombre `github-actions`. Se muestra una sola vez |

Si el panel nombra algo distinto (Supabase cambia los menús seguido), la publishable key es la que antes se llamaba *anon* y la secret key la que antes se llamaba *service_role*.

## Paso 3. Crear la clave de Gemini

1. Entrá a https://aistudio.google.com/apikey con tu cuenta de Google.
2. Tocá **Create API key**. No pide tarjeta. Copiala.

En el plan gratis Google puede usar el contenido para mejorar sus productos y hay un límite de pedidos por día. Sirve para probar; antes de abrirlo a alumnos reales conviene activar la facturación.

## Paso 4. Cargar las claves en GitHub

1. Entrá a https://github.com/frannpineroo/kora.ai/settings/secrets/actions
2. Por cada fila, tocá **New repository secret**, poné el nombre exacto y pegá el valor:

| Name | Valor |
| --- | --- |
| `SUPABASE_PROJECT_ID` | Project ID del paso 2 |
| `SUPABASE_DB_PASSWORD` | Database Password del paso 2 |
| `SUPABASE_ACCESS_TOKEN` | Access token del paso 2 |
| `SUPABASE_URL` | Project URL del paso 2 |
| `SUPABASE_SECRET_KEY` | Secret key del paso 2 |
| `GEMINI_API_KEY` | Clave del paso 3 |

GitHub guarda los secrets cifrados: después de guardarlos nadie los puede volver a ver, ni vos (si te equivocás, tocá **Update** y pegalo de nuevo).

## Paso 5. Crear las tablas en Supabase

1. Entrá a https://github.com/frannpineroo/kora.ai/actions/workflows/deploy-db.yml
2. Tocá **Run workflow** → rama `main` → **Run workflow**.
3. Esperá a que el círculo se ponga verde ✓ (uno o dos minutos).
4. Para comprobarlo, en Supabase abrí **Table Editor**: tienen que aparecer tablas como `profiles`, `subjects`, `materials`.

De acá en adelante esto corre solo cada vez que se mergea una migración nueva en `main`.

Si sale rojo ✗, tocá el paso que falló y leé el error. Lo más común: un secret con el nombre mal escrito o la contraseña de la base equivocada.

## Paso 6. Publicar la web en Vercel

1. Entrá a https://vercel.com/signup y elegí **Continue with GitHub** (plan **Hobby**).
2. Tocá **Add New… → Project** y en `kora.ai` tocá **Import**. Si no aparece, tocá **Adjust GitHub App Permissions** y dale acceso al repo.
3. En **Root Directory** tocá **Edit** y elegí `apps/web`. El *Framework Preset* tiene que decir **Next.js**.
4. Abrí **Environment Variables** y agregá:

| Key | Value |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Project URL del paso 2 |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Publishable key del paso 2 (¡no la secret!) |

5. Tocá **Deploy**. En unos minutos te da una dirección del estilo `https://kora-ai-xxxx.vercel.app`.

Cada vez que se mergea algo en `main`, Vercel vuelve a publicar solo. Cada PR también recibe una dirección de prueba.

## Paso 7. Decirle a Supabase cuál es la web

Para que los mails de registro y de login lleven a tu web y no a `localhost`:

1. En Supabase: **Authentication → URL Configuration**.
2. **Site URL**: la dirección de Vercel del paso 6.
3. En **Redirect URLs** tocá **Add URL** y poné esa misma dirección seguida de `/**` (por ejemplo `https://kora-ai-xxxx.vercel.app/**`).
4. **Save**.

## Paso 8. Prender el worker de resúmenes

1. Entrá a https://github.com/frannpineroo/kora.ai/actions/workflows/worker.yml
2. Tocá **Run workflow** → `main` → **Run workflow** para probarlo. Tiene que terminar en verde y decir *Cola vacía: listo.*

Desde ahí corre solo cada 5 minutos (cuando GitHub lo larga: los programados pueden atrasarse o saltearse): toma los PDFs pendientes, los resume con Gemini y sale. GitHub a veces demora las tareas programadas unos minutos, así que un resumen puede tardar entre 5 y 15 minutos en aparecer.

## Paso 8 bis (recomendado). Resúmenes al instante desde la web

Con esto la web empieza a resumir apenas subís el PDF, sin esperar al worker programado (que queda de respaldo).

1. En Vercel, entrá al proyecto → **Settings → Environment Variables**.
2. Agregá `SUPABASE_SECRET_KEY` con la clave secreta de Supabase (**Project Settings → API Keys → Secret keys**, la misma que cargaste en GitHub).
3. Agregá `GEMINI_API_KEY` con tu clave de Google AI Studio (la misma que cargaste en GitHub).
4. Dejá tildados los tres entornos y tocá **Save**. Después, en **Deployments**, abrí el último, menú **⋯ → Redeploy**.

Si Gemini está saturado o se agotó la cuota gratis del modelo principal, el resumen pasa solo a modelos más livianos (`gemini-3.5-flash-lite` y después `gemini-3.1-flash-lite`). Se puede cambiar con la variable `KORA_AI_FALLBACK_MODELS` (lista separada por comas, o `none`).

Las **Consultas** (el chat con kora sobre tus apuntes) también necesitan estas dos variables en Vercel: sin ellas, la pantalla de Consultas avisa que no están activadas.

Estas dos variables no empiezan con `NEXT_PUBLIC_`: quedan solo en el servidor y nunca llegan al navegador. Si faltan, la web sigue andando y los resúmenes los hace el worker de GitHub.

Las funciones de la web corren en São Paulo (`apps/web/vercel.json`), al lado de la base de Supabase, para que las páginas carguen rápido.

## Paso 9. Probar de punta a punta

1. Abrí la web y tocá **Crear cuenta**. Completá nombre, email y contraseña (8 caracteres o más).
2. Supabase te manda un mail de confirmación. Abrí el link: te lleva a la web ya con la sesión iniciada.
3. En **Mis materias** creá una materia, adentro un tema, y en el tema subí un PDF. Queda **En cola**.
4. La tarjeta muestra en qué paso va: **Subido → En cola → Resumiendo → Listo**. Con el paso 8 bis arranca en segundos; si no, cuando pasa el worker (paso 8). Cuando está **Listo**, tocá **Ver resumen**. No hace falta recargar la página.

El servicio de mails que trae Supabase gratis manda muy pocos mails por hora. Si estás probando con varias cuentas y no llegan, podés apagar la confirmación mientras tanto: **Authentication → Sign In / Providers → Email → Confirm email** (apagado) → **Save**. Con eso, al registrarte entrás directo sin mail. Volvé a prenderlo antes de abrirle la app a otra gente.

---

## Qué tener en cuenta

- **Todavía no hay pantalla de registro ni de login** en la web. Hasta que exista, la web online muestra la portada, pero no se puede subir un PDF desde ahí para probar el resumen de punta a punta.
- **El proyecto Free de Supabase se pausa** si pasa una semana sin uso. Se reactiva desde el panel con **Restore project**.
- **GitHub apaga las tareas programadas** si el repo pasa 60 días sin cambios. Se reactivan desde la pestaña Actions.
- **Ver qué pasó**: los logs del worker y de las migraciones están en la pestaña **Actions** del repo; los de la web, en Vercel → el proyecto → **Logs**.
- **Opcional**: para cambiar de proveedor o modelo de IA, en GitHub → Settings → Secrets and variables → Actions → pestaña **Variables**, se pueden crear `KORA_AI_PROVIDER` (`gemini` o `claude`), `KORA_AI_MODEL`, `GEMINI_PAID` y `WORKER_CONCURRENCY`. Para Claude además hace falta el secret `ANTHROPIC_API_KEY`.

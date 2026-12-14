-- kora.ai · cola de trabajos de IA para resumir materiales.
-- El usuario pide un resumen con public.request_material_summary(material_id):
-- se crea una fila en ai_outputs (status pending) y un trabajo en private.ai_jobs.
-- El worker (apps/worker, con la clave secreta) toma trabajos con
-- public.claim_ai_job(), extrae el texto, guarda los fragmentos y el resumen.

-- ───────────────────────────── Columnas nuevas ───────────────────────────────
alter table public.materials
  add column sha256 text;               -- hash del archivo, para reutilizar resúmenes
create index materials_sha256_idx on public.materials (sha256) where sha256 is not null;

alter table public.ai_outputs
  add column prompt_version text,
  add column input_tokens   int,
  add column output_tokens  int,
  add column cost_usd       numeric(10, 6),
  add column error          text;

-- ───────────────────────────── Cola ──────────────────────────────────────────
create type private.ai_job_status as enum ('queued', 'running', 'done', 'failed');

create table private.ai_jobs (
  id           bigint generated always as identity primary key,
  ai_output_id uuid not null references public.ai_outputs (id) on delete cascade,
  status       private.ai_job_status not null default 'queued',
  attempts     int not null default 0,
  max_attempts int not null default 3,
  run_after    timestamptz not null default now(),
  locked_at    timestamptz,
  last_error   text,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index ai_jobs_ready_idx on private.ai_jobs (run_after) where status = 'queued';
-- Un solo trabajo activo por salida de IA.
create unique index ai_jobs_active_idx on private.ai_jobs (ai_output_id)
  where status in ('queued', 'running');

create trigger ai_jobs_updated_at before update on private.ai_jobs
  for each row execute function private.set_updated_at();

-- El esquema private no se expone por la API, pero igual cerramos la tabla.
alter table private.ai_jobs enable row level security;
revoke all on private.ai_jobs from public, anon, authenticated;

-- ───────────────────────────── Pedir un resumen ──────────────────────────────
-- Devuelve el id de ai_outputs. Si el usuario ya tiene un resumen pendiente o
-- listo de ese material, devuelve ese mismo (no duplica trabajo ni costo).
create function public.request_material_summary(p_material uuid)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_uid    uuid := (select auth.uid());
  v_output uuid;
  v_kind   public.material_kind;
begin
  if v_uid is null then
    raise exception 'Necesitás iniciar sesión' using errcode = '28000';
  end if;
  if not private.can_view_material(p_material) then
    raise exception 'Material no encontrado' using errcode = 'P0002';
  end if;

  select kind into v_kind from public.materials where id = p_material;
  if v_kind <> 'pdf' then
    raise exception 'Por ahora solo se pueden resumir PDFs' using errcode = '22023';
  end if;

  select id into v_output from public.ai_outputs
  where material_id = p_material and owner_id = v_uid and kind = 'summary'
    and status in ('pending', 'processing', 'ready')
  order by created_at desc
  limit 1;
  if v_output is not null then
    return v_output;
  end if;

  insert into public.ai_outputs (material_id, kind, owner_id, status)
  values (p_material, 'summary', v_uid, 'pending')
  returning id into v_output;

  insert into private.ai_jobs (ai_output_id) values (v_output);
  return v_output;
end $$;

revoke execute on function public.request_material_summary(uuid) from public, anon;
grant execute on function public.request_material_summary(uuid) to authenticated;

-- Reintentar un resumen que falló.
create function public.retry_material_summary(p_output uuid)
returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.ai_outputs set status = 'pending', error = null
  where id = p_output and owner_id = (select auth.uid()) and status = 'failed';
  if not found then
    raise exception 'No hay un resumen fallido para reintentar' using errcode = 'P0002';
  end if;
  insert into private.ai_jobs (ai_output_id) values (p_output);
end $$;

revoke execute on function public.retry_material_summary(uuid) from public, anon;
grant execute on function public.retry_material_summary(uuid) to authenticated;

-- ───────────────────────────── Worker ────────────────────────────────────────
-- Toma el próximo trabajo listo (o uno trabado hace más de 15 minutos).
-- Solo para la clave secreta (service_role).
create function public.claim_ai_job()
returns table (job_id bigint, ai_output_id uuid, attempts int)
language plpgsql security definer set search_path = '' as $$
begin
  return query
  update private.ai_jobs j
  set status = 'running', attempts = j.attempts + 1, locked_at = now()
  where j.id = (
    select q.id from private.ai_jobs q
    where (q.status = 'queued' and q.run_after <= now())
       or (q.status = 'running' and q.locked_at < now() - interval '15 minutes')
    order by q.run_after
    for update skip locked
    limit 1
  )
  returning j.id, j.ai_output_id, j.attempts;
end $$;

-- Cierra un trabajo. Si falló, se puede reintentar (p_retry) y quedan intentos,
-- vuelve a la cola con espera creciente (30 s, 60 s, ...).
create function public.finish_ai_job(p_job bigint, p_error text default null, p_retry boolean default true)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_job private.ai_jobs;
begin
  select * into v_job from private.ai_jobs where id = p_job for update;
  if not found then
    return;
  end if;

  if p_error is null then
    update private.ai_jobs set status = 'done', last_error = null where id = p_job;
  elsif p_retry and v_job.attempts < v_job.max_attempts then
    update private.ai_jobs
    set status = 'queued', last_error = p_error,
        run_after = now() + make_interval(secs => 30 * power(2, v_job.attempts - 1))
    where id = p_job;
    update public.ai_outputs set status = 'pending' where id = v_job.ai_output_id;
  else
    update private.ai_jobs set status = 'failed', last_error = p_error where id = p_job;
    update public.ai_outputs set status = 'failed', error = p_error where id = v_job.ai_output_id;
  end if;
end $$;

revoke execute on function public.claim_ai_job() from public, anon, authenticated;
revoke execute on function public.finish_ai_job(bigint, text, boolean) from public, anon, authenticated;
grant execute on function public.claim_ai_job() to service_role;
grant execute on function public.finish_ai_job(bigint, text, boolean) to service_role;

-- ───────────────────────────── Realtime ──────────────────────────────────────
-- La app ve el avance (pendiente, procesando, listo) sin recargar. Respeta RLS.
alter publication supabase_realtime add table public.materials, public.ai_outputs;

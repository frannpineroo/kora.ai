-- kora.ai · la materia como espacio de estudio.
-- Antes: materia → temas → PDFs, y un resumen por PDF.
-- Ahora: el alumno suma todas sus fuentes a la materia (PDF, Word, enlaces) y la IA
-- las organiza en módulos (temas generados, cada uno con su resumen), ejercicios,
-- fechas, enlaces y datos de la cursada. Los temas creados a mano siguen andando.

-- ───────────────────────────── Fuentes a nivel materia ───────────────────────
-- Un material puede no tener tema: es una fuente de toda la materia.
alter table public.materials alter column topic_id drop not null;

-- Con tema, subject_id sale del tema (como antes). Sin tema, queda el que vino
-- y la política de insert ya exige poder editar esa materia.
create or replace function private.material_subject() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.topic_id is not null then
    select subject_id into new.subject_id from public.topics where id = new.topic_id;
  end if;
  return new;
end $$;

-- ───────────────────────────── Módulos generados ─────────────────────────────
-- origin: 'user' = tema creado a mano; 'ai' = módulo armado por la IA (se rehace
-- cada vez que se vuelve a organizar la materia).
-- refs: de dónde sale el módulo, [{ material_id, from, to }] (páginas; 0 = sin página).
alter table public.topics
  add column description text,
  add column origin      text not null default 'user' check (origin in ('user', 'ai')),
  add column refs        jsonb not null default '[]'::jsonb;

-- ───────────────────────────── Plan de la materia ────────────────────────────
-- El trabajo "organizar materia" es una salida de IA de toda la materia (sin
-- material ni tema). Su content guarda el resultado: cantidades y fuentes salteadas.
alter type public.ai_output_kind add value if not exists 'study_plan';

alter table public.ai_outputs drop constraint if exists ai_outputs_check;
alter table public.ai_outputs add constraint ai_outputs_target_check
  check (num_nonnulls(material_id, topic_id) <= 1);

create or replace function private.ai_output_subject() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.material_id is not null then
    select subject_id into new.subject_id from public.materials where id = new.material_id;
  elsif new.topic_id is not null then
    select subject_id into new.subject_id from public.topics where id = new.topic_id;
  end if;
  return new;
end $$;

-- ───────────────────────────── Ejercicios, fechas, enlaces y datos ───────────
create type public.subject_item_kind as enum ('exercise', 'date', 'link', 'fact');

create table public.subject_items (
  id          uuid primary key default gen_random_uuid(),
  subject_id  uuid not null references public.subjects (id) on delete cascade,
  topic_id    uuid references public.topics (id) on delete cascade,  -- módulo, si corresponde
  kind        public.subject_item_kind not null,
  title       text not null,      -- enunciado, nombre de la fecha, título del enlace o del dato
  body        text,               -- pista, detalle o descripción
  url         text,               -- enlaces
  due_on      date,               -- fechas
  difficulty  smallint check (difficulty between 1 and 3),  -- ejercicios
  refs        jsonb not null default '[]'::jsonb,           -- [{ material_id, from, to }]
  position    int not null default 0,
  origin      text not null default 'ai' check (origin in ('user', 'ai')),
  done_at     timestamptz,        -- ejercicio hecho
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index subject_items_subject_idx on public.subject_items (subject_id, kind, position);
create index subject_items_topic_idx on public.subject_items (topic_id) where topic_id is not null;

create trigger set_updated_at before update on public.subject_items
  for each row execute function private.set_updated_at();

alter table public.subject_items enable row level security;

create policy "subject_items: ver" on public.subject_items for select to authenticated
  using (private.can_view_subject(subject_id));
create policy "subject_items: crear" on public.subject_items for insert to authenticated
  with check (private.can_edit_subject(subject_id));
create policy "subject_items: editar" on public.subject_items for update to authenticated
  using (private.can_edit_subject(subject_id)) with check (private.can_edit_subject(subject_id));
create policy "subject_items: borrar" on public.subject_items for delete to authenticated
  using (private.can_edit_subject(subject_id));

grant select, insert, update, delete on public.subject_items to authenticated;

-- ───────────────────────────── Pedir que se organice la materia ──────────────
-- Devuelve el id de ai_outputs (kind study_plan). Si ya hay uno pendiente o en
-- curso, devuelve ese. Si ya hay uno listo, crea uno nuevo (se vuelve a organizar
-- con las fuentes de ahora). plpgsql: 'study_plan' se agrega en esta misma migración.
create function public.request_subject_organization(p_subject uuid)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_uid    uuid := (select auth.uid());
  v_output uuid;
begin
  if v_uid is null then
    raise exception 'Necesitás iniciar sesión' using errcode = '28000';
  end if;
  if not private.can_edit_subject(p_subject) then
    raise exception 'Materia no encontrada' using errcode = 'P0002';
  end if;
  if not exists (
    select 1 from public.materials
    where subject_id = p_subject and storage_path is not null and kind in ('pdf', 'document')
  ) then
    raise exception 'Sumá al menos un PDF o un documento de Word para organizar la materia' using errcode = '22023';
  end if;

  select id into v_output from public.ai_outputs
  where subject_id = p_subject and owner_id = v_uid and kind::text = 'study_plan'
    and material_id is null and topic_id is null
    and status in ('pending', 'processing')
  order by created_at desc
  limit 1;
  if v_output is not null then
    return v_output;
  end if;

  insert into public.ai_outputs (subject_id, kind, owner_id, status)
  values (p_subject, 'study_plan'::text::public.ai_output_kind, v_uid, 'pending')
  returning id into v_output;

  insert into private.ai_jobs (ai_output_id) values (v_output);
  return v_output;
end $$;

revoke execute on function public.request_subject_organization(uuid) from public, anon;
grant execute on function public.request_subject_organization(uuid) to authenticated;

-- ───────────────────────────── Realtime ──────────────────────────────────────
alter publication supabase_realtime add table public.subject_items;

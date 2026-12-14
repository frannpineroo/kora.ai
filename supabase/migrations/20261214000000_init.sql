-- kora.ai · esquema inicial: perfiles, instituciones, aulas, materias, temas,
-- materiales, salidas de IA y chat. Pensado para Supabase (Postgres 15+).
-- Todas las tablas de `public` tienen RLS. Las funciones auxiliares viven en
-- el esquema `private`, que la API de datos no expone.

-- ───────────────────────────── 0. Extensiones y esquemas ─────────────────────
create extension if not exists vector with schema extensions;
create schema if not exists private;
grant usage on schema private to authenticated;

-- ───────────────────────────── 1. Tipos ──────────────────────────────────────
create type public.account_type        as enum ('student', 'teacher', 'self_learner', 'institution_staff');
create type public.institution_role    as enum ('owner', 'admin', 'teacher', 'student');
create type public.classroom_role      as enum ('teacher', 'assistant', 'student');
create type public.classroom_visibility as enum ('private', 'institution', 'public');
create type public.material_kind       as enum ('pdf', 'document', 'slides', 'video_file', 'video_url', 'link', 'note');
create type public.processing_status   as enum ('pending', 'processing', 'ready', 'failed');
create type public.ai_output_kind      as enum ('summary', 'key_points', 'flashcards', 'quiz');
create type public.conversation_kind   as enum ('direct', 'classroom', 'ai_tutor');
create type public.message_role        as enum ('user', 'assistant', 'system');

-- ───────────────────────────── 2. Tablas ─────────────────────────────────────
create table public.profiles (
  id           uuid primary key references auth.users (id) on delete cascade,
  full_name    text not null default '',
  avatar_url   text,
  account_type public.account_type not null default 'self_learner',
  locale       text not null default 'es',
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create table public.institutions (
  id                 uuid primary key default gen_random_uuid(),
  name               text not null,
  slug               text not null unique check (slug ~ '^[a-z0-9-]{3,64}$'),
  logo_url           text,
  email_domain       text unique,          -- ej. 'uba.ar'; solo cuenta si está verificado
  domain_verified_at timestamptz,          -- lo setea un admin de plataforma
  verified_at        timestamptz,          -- institución verificada por kora.ai
  created_by         uuid not null default auth.uid() references public.profiles (id),
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);

create table public.institution_members (
  institution_id uuid not null references public.institutions (id) on delete cascade,
  user_id        uuid not null references public.profiles (id) on delete cascade,
  role           public.institution_role not null default 'student',
  created_at     timestamptz not null default now(),
  primary key (institution_id, user_id)
);
-- Solo kora.ai (clave secreta) marca una institución o su dominio como verificados.
revoke update on public.institutions from authenticated;
grant update (name, slug, logo_url, email_domain) on public.institutions to authenticated;

create index institution_members_user_idx on public.institution_members (user_id);

create table public.classrooms (
  id             uuid primary key default gen_random_uuid(),
  institution_id uuid references public.institutions (id) on delete cascade, -- null = profesor independiente
  name           text not null,
  description    text,
  period         text,                                   -- ej. '2027-1C'
  visibility     public.classroom_visibility not null default 'private',
  join_code      text not null unique
                 default upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8)),
  created_by     uuid not null default auth.uid() references public.profiles (id),
  archived_at    timestamptz,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  constraint institution_visibility_needs_institution
    check (visibility <> 'institution' or institution_id is not null)
);
create index classrooms_institution_idx on public.classrooms (institution_id);
create index classrooms_public_idx on public.classrooms (visibility) where visibility = 'public';

create table public.classroom_members (
  classroom_id uuid not null references public.classrooms (id) on delete cascade,
  user_id      uuid not null references public.profiles (id) on delete cascade,
  role         public.classroom_role not null default 'student',
  joined_at    timestamptz not null default now(),
  primary key (classroom_id, user_id)
);
create index classroom_members_user_idx on public.classroom_members (user_id);

create table public.invitations (
  id             uuid primary key default gen_random_uuid(),
  institution_id uuid references public.institutions (id) on delete cascade,
  classroom_id   uuid references public.classrooms (id) on delete cascade,
  email          text not null check (email = lower(email)),
  role           text not null check (role in ('admin', 'teacher', 'assistant', 'student')),
  token          uuid not null unique default gen_random_uuid(),
  invited_by     uuid not null default auth.uid() references public.profiles (id),
  expires_at     timestamptz not null default now() + interval '14 days',
  accepted_at    timestamptz,
  created_at     timestamptz not null default now(),
  check (num_nonnulls(institution_id, classroom_id) = 1),
  check (classroom_id is null or role in ('teacher', 'assistant', 'student')),
  check (institution_id is null or role in ('admin', 'teacher', 'student'))
);
create index invitations_email_idx on public.invitations (email) where accepted_at is null;

-- Materia: personal (owner_id) o de un aula (classroom_id), nunca ambas.
create table public.subjects (
  id           uuid primary key default gen_random_uuid(),
  owner_id     uuid references public.profiles (id) on delete cascade,
  classroom_id uuid references public.classrooms (id) on delete cascade,
  name         text not null,
  color        text,
  position     int not null default 0,
  created_by   uuid not null default auth.uid() references public.profiles (id),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  check (num_nonnulls(owner_id, classroom_id) = 1)
);
create index subjects_owner_idx on public.subjects (owner_id);
create index subjects_classroom_idx on public.subjects (classroom_id);

create table public.topics (
  id              uuid primary key default gen_random_uuid(),
  subject_id      uuid not null references public.subjects (id) on delete cascade,
  parent_topic_id uuid references public.topics (id) on delete cascade,  -- subtemas opcionales
  title           text not null,
  position        int not null default 0,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create index topics_subject_idx on public.topics (subject_id);

create table public.materials (
  id               uuid primary key default gen_random_uuid(),
  topic_id         uuid not null references public.topics (id) on delete cascade,
  subject_id       uuid not null references public.subjects (id) on delete cascade, -- copiado de topic por trigger
  kind             public.material_kind not null,
  title            text not null,
  storage_path     text,          -- bucket 'materials': {subject_id}/{material_id}/{archivo}
  external_url     text,          -- YouTube, Drive, web
  body             text,          -- solo para kind = 'note'
  mime_type        text,
  size_bytes       bigint,
  page_count       int,
  duration_seconds int,
  status           public.processing_status not null default 'pending',
  error            text,
  uploaded_by      uuid not null default auth.uid() references public.profiles (id),
  published_at     timestamptz,   -- en aulas: null = borrador visible solo a docentes
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  check (storage_path is not null or external_url is not null or kind = 'note')
);
create index materials_topic_idx on public.materials (topic_id);
create index materials_subject_idx on public.materials (subject_id);

-- Texto extraído en fragmentos + embedding, para RAG de los agentes.
create table public.material_chunks (
  id            bigint generated always as identity primary key,
  material_id   uuid not null references public.materials (id) on delete cascade,
  subject_id    uuid not null references public.subjects (id) on delete cascade,
  chunk_index   int not null,
  content       text not null,
  page          int,             -- PDFs / slides
  start_seconds int,             -- videos
  token_count   int,
  embedding     extensions.vector(1536),
  unique (material_id, chunk_index)
);
create index material_chunks_subject_idx on public.material_chunks (subject_id);
create index material_chunks_embedding_idx on public.material_chunks
  using hnsw (embedding extensions.vector_cosine_ops);

-- Resúmenes, puntos clave, flashcards, quizzes. De un material o de un tema entero.
create table public.ai_outputs (
  id          uuid primary key default gen_random_uuid(),
  material_id uuid references public.materials (id) on delete cascade,
  topic_id    uuid references public.topics (id) on delete cascade,
  subject_id  uuid not null references public.subjects (id) on delete cascade, -- copiado por trigger
  kind        public.ai_output_kind not null,
  content     jsonb not null default '{}'::jsonb,  -- { markdown, items[], sources[] }
  model       text,
  status      public.processing_status not null default 'pending',
  owner_id    uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  is_shared   boolean not null default false,       -- compartido con quienes ven la materia
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  check (num_nonnulls(material_id, topic_id) = 1)
);
create index ai_outputs_subject_idx on public.ai_outputs (subject_id);
create index ai_outputs_owner_idx on public.ai_outputs (owner_id);
create index ai_outputs_material_idx on public.ai_outputs (material_id);

create table public.conversations (
  id              uuid primary key default gen_random_uuid(),
  kind            public.conversation_kind not null,
  classroom_id    uuid references public.classrooms (id) on delete cascade,
  subject_id      uuid references public.subjects (id) on delete set null, -- contexto del tutor IA
  title           text,
  created_by      uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  last_message_at timestamptz,
  created_at      timestamptz not null default now(),
  check (kind <> 'classroom' or classroom_id is not null)
);
create unique index conversations_one_per_classroom on public.conversations (classroom_id) where kind = 'classroom';
create index conversations_creator_idx on public.conversations (created_by);

-- Participantes de chats 'direct'. Los de 'classroom' salen de classroom_members; 'ai_tutor' es de su creador.
create table public.conversation_members (
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  user_id         uuid not null references public.profiles (id) on delete cascade,
  last_read_at    timestamptz,
  primary key (conversation_id, user_id)
);
create index conversation_members_user_idx on public.conversation_members (user_id);

create table public.messages (
  id              bigint generated always as identity primary key,
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  sender_id       uuid default auth.uid() references public.profiles (id) on delete set null, -- null = agente de IA
  role            public.message_role not null default 'user',
  body            text not null,
  citations       jsonb,          -- [{chunk_id, material_id, page}]
  created_at      timestamptz not null default now(),
  edited_at       timestamptz,
  deleted_at      timestamptz
);
create index messages_conversation_idx on public.messages (conversation_id, created_at desc);

-- ───────────────────────────── 3. Funciones auxiliares (private) ─────────────
-- security definer: leen tablas con RLS sin recursión. search_path vacío.

create function private.institution_role(p_institution uuid)
returns public.institution_role language sql stable security definer set search_path = '' as $$
  select role from public.institution_members
  where institution_id = p_institution and user_id = (select auth.uid())
$$;

create function private.is_institution_admin(p_institution uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(private.institution_role(p_institution) in ('owner', 'admin'), false)
$$;

create function private.classroom_role(p_classroom uuid)
returns public.classroom_role language sql stable security definer set search_path = '' as $$
  select role from public.classroom_members
  where classroom_id = p_classroom and user_id = (select auth.uid())
$$;

-- Docente del aula (teacher o assistant) o admin de su institución.
create function private.can_teach_classroom(p_classroom uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(private.classroom_role(p_classroom) in ('teacher', 'assistant'), false)
      or exists (select 1 from public.classrooms c
                 where c.id = p_classroom and c.institution_id is not null
                   and private.is_institution_admin(c.institution_id))
$$;

-- Configurar el aula (nombre, visibilidad, miembros): teacher o admin de institución.
create function private.can_manage_classroom(p_classroom uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(private.classroom_role(p_classroom) = 'teacher', false)
      or exists (select 1 from public.classrooms c
                 where c.id = p_classroom and c.institution_id is not null
                   and private.is_institution_admin(c.institution_id))
$$;

create function private.can_view_classroom(p_classroom uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.classrooms c
    where c.id = p_classroom and (
         c.visibility = 'public'
      or c.created_by = (select auth.uid())
      or private.classroom_role(c.id) is not null
      or (c.institution_id is not null and (
            (c.visibility = 'institution' and private.institution_role(c.institution_id) is not null)
         or private.is_institution_admin(c.institution_id)))
    ))
$$;

-- Un alumno puede entrar solo (sin código) a aulas públicas o de su institución.
create function private.can_self_join_classroom(p_classroom uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.classrooms c
    where c.id = p_classroom and c.archived_at is null and (
         c.visibility = 'public'
      or (c.visibility = 'institution' and private.institution_role(c.institution_id) is not null)))
$$;

create function private.can_view_subject(p_subject uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.subjects s
    where s.id = p_subject and (
         s.owner_id = (select auth.uid())
      or (s.classroom_id is not null and private.can_view_classroom(s.classroom_id))))
$$;

create function private.can_edit_subject(p_subject uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.subjects s
    where s.id = p_subject and (
         s.owner_id = (select auth.uid())
      or (s.classroom_id is not null and private.can_teach_classroom(s.classroom_id))))
$$;

create function private.can_view_material(p_material uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.materials m
    where m.id = p_material and (
         private.can_edit_subject(m.subject_id)
      or (m.published_at is not null and private.can_view_subject(m.subject_id))))
$$;

create function private.can_edit_material(p_material uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.materials m
                 where m.id = p_material and private.can_edit_subject(m.subject_id))
$$;

create function private.can_access_conversation(p_conversation uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.conversations c
    where c.id = p_conversation and (
         (c.kind = 'classroom' and (private.classroom_role(c.classroom_id) is not null
                                    or private.can_manage_classroom(c.classroom_id)))
      or (c.kind = 'ai_tutor' and c.created_by = (select auth.uid()))
      or exists (select 1 from public.conversation_members cm
                 where cm.conversation_id = c.id and cm.user_id = (select auth.uid()))))
$$;

-- ¿Compartimos aula, institución o conversación? (para ver el perfil del otro)
create function private.shares_context(p_user uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.classroom_members a
                 join public.classroom_members b using (classroom_id)
                 where a.user_id = (select auth.uid()) and b.user_id = p_user)
      or exists (select 1 from public.institution_members a
                 join public.institution_members b using (institution_id)
                 where a.user_id = (select auth.uid()) and b.user_id = p_user)
      or exists (select 1 from public.conversation_members a
                 join public.conversation_members b using (conversation_id)
                 where a.user_id = (select auth.uid()) and b.user_id = p_user)
$$;

grant execute on all functions in schema private to authenticated;

-- ───────────────────────────── 4. Triggers ───────────────────────────────────
create function private.set_updated_at() returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end $$;

create trigger set_updated_at before update on public.profiles     for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.institutions for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.classrooms   for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.subjects     for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.topics       for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.materials    for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.ai_outputs   for each row execute function private.set_updated_at();

-- Alta de usuario → perfil.
create function private.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, full_name, avatar_url, account_type)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name', ''),
    new.raw_user_meta_data ->> 'avatar_url',
    coalesce((new.raw_user_meta_data ->> 'account_type')::public.account_type, 'self_learner')
  );
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function private.handle_new_user();

-- Quien crea la institución queda como owner.
create function private.handle_new_institution() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.institution_members (institution_id, user_id, role)
  values (new.id, new.created_by, 'owner');
  return new;
end $$;
create trigger on_institution_created after insert on public.institutions
  for each row execute function private.handle_new_institution();

-- Quien crea el aula queda como teacher; se crea el chat del aula.
create function private.handle_new_classroom() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.classroom_members (classroom_id, user_id, role)
  values (new.id, new.created_by, 'teacher');
  insert into public.conversations (kind, classroom_id, title, created_by)
  values ('classroom', new.id, new.name, new.created_by);
  return new;
end $$;
create trigger on_classroom_created after insert on public.classrooms
  for each row execute function private.handle_new_classroom();

-- materials.subject_id siempre igual al del tema.
create function private.material_subject() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  select subject_id into new.subject_id from public.topics where id = new.topic_id;
  return new;
end $$;
create trigger material_subject before insert or update of topic_id on public.materials
  for each row execute function private.material_subject();

-- material_chunks / ai_outputs: subject_id derivado.
create function private.chunk_subject() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  select subject_id into new.subject_id from public.materials where id = new.material_id;
  return new;
end $$;
create trigger chunk_subject before insert on public.material_chunks
  for each row execute function private.chunk_subject();

create function private.ai_output_subject() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.material_id is not null then
    select subject_id into new.subject_id from public.materials where id = new.material_id;
  else
    select subject_id into new.subject_id from public.topics where id = new.topic_id;
  end if;
  return new;
end $$;
create trigger ai_output_subject before insert on public.ai_outputs
  for each row execute function private.ai_output_subject();

create function private.touch_conversation() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.conversations set last_message_at = new.created_at where id = new.conversation_id;
  return new;
end $$;
create trigger touch_conversation after insert on public.messages
  for each row execute function private.touch_conversation();

-- ───────────────────────────── 5. RPC para el cliente ────────────────────────
-- Entrar a un aula con código.
create function public.join_classroom(p_code text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_classroom uuid;
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  select id into v_classroom from public.classrooms
  where join_code = upper(trim(p_code)) and archived_at is null;
  if v_classroom is null then raise exception 'invalid code'; end if;
  insert into public.classroom_members (classroom_id, user_id, role)
  values (v_classroom, auth.uid(), 'student')
  on conflict do nothing;
  return v_classroom;
end $$;

-- Aceptar invitación (el email tiene que coincidir con el del usuario).
create function public.accept_invitation(p_token uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare inv public.invitations;
begin
  select * into inv from public.invitations
  where token = p_token and accepted_at is null and expires_at > now();
  if inv.id is null then raise exception 'invalid or expired invitation'; end if;
  if inv.email <> lower((select email from auth.users where id = auth.uid())) then
    raise exception 'invitation is for another email';
  end if;
  if inv.institution_id is not null then
    insert into public.institution_members (institution_id, user_id, role)
    values (inv.institution_id, auth.uid(), inv.role::public.institution_role)
    on conflict (institution_id, user_id) do update set role = excluded.role;
  else
    insert into public.classroom_members (classroom_id, user_id, role)
    values (inv.classroom_id, auth.uid(), inv.role::public.classroom_role)
    on conflict (classroom_id, user_id) do update set role = excluded.role;
  end if;
  update public.invitations set accepted_at = now() where id = inv.id;
end $$;

-- Chat directo: solo entre personas que comparten aula o institución.
create function public.start_direct_conversation(p_other uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_conv uuid;
begin
  if auth.uid() is null or p_other = auth.uid() then raise exception 'invalid user'; end if;
  if not (
       exists (select 1 from public.classroom_members a join public.classroom_members b using (classroom_id)
               where a.user_id = auth.uid() and b.user_id = p_other)
    or exists (select 1 from public.institution_members a join public.institution_members b using (institution_id)
               where a.user_id = auth.uid() and b.user_id = p_other)) then
    raise exception 'no shared classroom or institution';
  end if;
  select c.id into v_conv from public.conversations c
  where c.kind = 'direct'
    and exists (select 1 from public.conversation_members m where m.conversation_id = c.id and m.user_id = auth.uid())
    and exists (select 1 from public.conversation_members m where m.conversation_id = c.id and m.user_id = p_other)
  limit 1;
  if v_conv is not null then return v_conv; end if;
  insert into public.conversations (kind, created_by) values ('direct', auth.uid()) returning id into v_conv;
  insert into public.conversation_members (conversation_id, user_id) values (v_conv, auth.uid()), (v_conv, p_other);
  return v_conv;
end $$;

revoke execute on function public.join_classroom(text), public.accept_invitation(uuid),
  public.start_direct_conversation(uuid) from public, anon;
grant execute on function public.join_classroom(text), public.accept_invitation(uuid),
  public.start_direct_conversation(uuid) to authenticated;

-- ───────────────────────────── 6. RLS ────────────────────────────────────────
alter table public.profiles             enable row level security;
alter table public.institutions         enable row level security;
alter table public.institution_members  enable row level security;
alter table public.classrooms           enable row level security;
alter table public.classroom_members    enable row level security;
alter table public.invitations          enable row level security;
alter table public.subjects             enable row level security;
alter table public.topics               enable row level security;
alter table public.materials            enable row level security;
alter table public.material_chunks      enable row level security;
alter table public.ai_outputs           enable row level security;
alter table public.conversations        enable row level security;
alter table public.conversation_members enable row level security;
alter table public.messages             enable row level security;

-- profiles
create policy "profiles: ver propio o con contexto compartido" on public.profiles for select to authenticated
  using (id = (select auth.uid()) or private.shares_context(id));
create policy "profiles: editar propio" on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- institutions (directorio visible para usuarios logueados)
create policy "institutions: ver" on public.institutions for select to authenticated using (true);
create policy "institutions: crear" on public.institutions for insert to authenticated
  with check (created_by = (select auth.uid()) and verified_at is null and domain_verified_at is null);
create policy "institutions: editar (admin)" on public.institutions for update to authenticated
  using (private.is_institution_admin(id)) with check (private.is_institution_admin(id));
create policy "institutions: borrar (owner)" on public.institutions for delete to authenticated
  using (private.institution_role(id) = 'owner');

-- institution_members
create policy "inst_members: ver" on public.institution_members for select to authenticated
  using (user_id = (select auth.uid()) or private.institution_role(institution_id) in ('owner', 'admin', 'teacher'));
create policy "inst_members: alta (admin)" on public.institution_members for insert to authenticated
  with check (private.is_institution_admin(institution_id) and role <> 'owner');
create policy "inst_members: cambiar rol (admin)" on public.institution_members for update to authenticated
  using (private.is_institution_admin(institution_id) and role <> 'owner')
  with check (private.is_institution_admin(institution_id) and role <> 'owner');
create policy "inst_members: salir o expulsar" on public.institution_members for delete to authenticated
  using (role <> 'owner' and (user_id = (select auth.uid()) or private.is_institution_admin(institution_id)));

-- classrooms
-- Usa las columnas de la fila (no can_view_classroom(id)) para que INSERT … RETURNING funcione:
-- dentro de la misma sentencia la función todavía no ve la fila nueva.
create policy "classrooms: ver" on public.classrooms for select to authenticated
  using (created_by = (select auth.uid())
      or visibility = 'public'
      or private.classroom_role(id) is not null
      or (institution_id is not null and (
            (visibility = 'institution' and private.institution_role(institution_id) is not null)
         or private.is_institution_admin(institution_id))));
create policy "classrooms: crear" on public.classrooms for insert to authenticated
  with check (created_by = (select auth.uid()) and (
    institution_id is null or private.institution_role(institution_id) in ('owner', 'admin', 'teacher')));
create policy "classrooms: editar" on public.classrooms for update to authenticated
  using (private.can_manage_classroom(id)) with check (private.can_manage_classroom(id));
create policy "classrooms: borrar" on public.classrooms for delete to authenticated
  using (private.can_manage_classroom(id));

-- classroom_members
create policy "class_members: ver compañeros" on public.classroom_members for select to authenticated
  using (user_id = (select auth.uid())
      or private.classroom_role(classroom_id) is not null
      or private.can_manage_classroom(classroom_id));
create policy "class_members: unirse solo o agregar (docente)" on public.classroom_members for insert to authenticated
  with check (
    (user_id = (select auth.uid()) and role = 'student' and private.can_self_join_classroom(classroom_id))
    or private.can_manage_classroom(classroom_id));
create policy "class_members: cambiar rol (docente)" on public.classroom_members for update to authenticated
  using (private.can_manage_classroom(classroom_id)) with check (private.can_manage_classroom(classroom_id));
create policy "class_members: salir o expulsar" on public.classroom_members for delete to authenticated
  using (user_id = (select auth.uid()) or private.can_manage_classroom(classroom_id));

-- invitations
create policy "invitations: ver (quien invita o admin)" on public.invitations for select to authenticated
  using (invited_by = (select auth.uid())
      or (institution_id is not null and private.is_institution_admin(institution_id))
      or (classroom_id is not null and private.can_manage_classroom(classroom_id)));
create policy "invitations: crear" on public.invitations for insert to authenticated
  with check (invited_by = (select auth.uid()) and (
       (institution_id is not null and private.is_institution_admin(institution_id))
    or (classroom_id is not null and private.can_manage_classroom(classroom_id))));
create policy "invitations: revocar" on public.invitations for delete to authenticated
  using (invited_by = (select auth.uid())
      or (institution_id is not null and private.is_institution_admin(institution_id))
      or (classroom_id is not null and private.can_manage_classroom(classroom_id)));

-- subjects
create policy "subjects: ver" on public.subjects for select to authenticated
  using (owner_id = (select auth.uid())
      or (classroom_id is not null and private.can_view_classroom(classroom_id)));
create policy "subjects: crear" on public.subjects for insert to authenticated
  with check ((owner_id = (select auth.uid()) and classroom_id is null)
           or (owner_id is null and classroom_id is not null and private.can_teach_classroom(classroom_id)));
create policy "subjects: editar" on public.subjects for update to authenticated
  using (owner_id = (select auth.uid()) or (classroom_id is not null and private.can_teach_classroom(classroom_id)))
  with check ((owner_id = (select auth.uid()) and classroom_id is null)
           or (owner_id is null and classroom_id is not null and private.can_teach_classroom(classroom_id)));
create policy "subjects: borrar" on public.subjects for delete to authenticated
  using (owner_id = (select auth.uid()) or (classroom_id is not null and private.can_teach_classroom(classroom_id)));

-- topics
create policy "topics: ver" on public.topics for select to authenticated using (private.can_view_subject(subject_id));
create policy "topics: crear" on public.topics for insert to authenticated with check (private.can_edit_subject(subject_id));
create policy "topics: editar" on public.topics for update to authenticated
  using (private.can_edit_subject(subject_id)) with check (private.can_edit_subject(subject_id));
create policy "topics: borrar" on public.topics for delete to authenticated using (private.can_edit_subject(subject_id));

-- materials (los borradores de aula solo los ven docentes)
create policy "materials: ver" on public.materials for select to authenticated
  using (private.can_edit_subject(subject_id)
      or (published_at is not null and private.can_view_subject(subject_id)));
create policy "materials: crear" on public.materials for insert to authenticated
  with check (uploaded_by = (select auth.uid()) and private.can_edit_subject(subject_id)
              and status = 'pending');
create policy "materials: editar" on public.materials for update to authenticated
  using (private.can_edit_subject(subject_id)) with check (private.can_edit_subject(subject_id));
create policy "materials: borrar" on public.materials for delete to authenticated
  using (private.can_edit_subject(subject_id));

-- material_chunks: lectura para quien ve el material; escritura solo desde el backend.
create policy "chunks: ver" on public.material_chunks for select to authenticated
  using (private.can_view_material(material_id));

-- ai_outputs: privados del dueño salvo que se compartan; los crea el backend.
create policy "ai_outputs: ver" on public.ai_outputs for select to authenticated
  using (owner_id = (select auth.uid())
      or (is_shared and status = 'ready' and (
            (material_id is not null and private.can_view_material(material_id))
         or (material_id is null and private.can_view_subject(subject_id)))));
create policy "ai_outputs: compartir o editar propio" on public.ai_outputs for update to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()) and (not is_shared or private.can_edit_subject(subject_id)));
create policy "ai_outputs: borrar propio o docente" on public.ai_outputs for delete to authenticated
  using (owner_id = (select auth.uid()) or private.can_edit_subject(subject_id));

-- conversations
create policy "conversations: ver" on public.conversations for select to authenticated
  using (created_by = (select auth.uid()) or private.can_access_conversation(id));
create policy "conversations: crear tutor IA" on public.conversations for insert to authenticated
  with check (kind = 'ai_tutor' and created_by = (select auth.uid())
              and (subject_id is null or private.can_view_subject(subject_id)));
create policy "conversations: renombrar propia" on public.conversations for update to authenticated
  using (created_by = (select auth.uid()) and kind <> 'classroom')
  with check (created_by = (select auth.uid()) and kind <> 'classroom');
create policy "conversations: borrar tutor IA propio" on public.conversations for delete to authenticated
  using (created_by = (select auth.uid()) and kind = 'ai_tutor');

-- conversation_members
create policy "conv_members: ver" on public.conversation_members for select to authenticated
  using (private.can_access_conversation(conversation_id));
create policy "conv_members: marcar leído" on public.conversation_members for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- messages
create policy "messages: ver" on public.messages for select to authenticated
  using (private.can_access_conversation(conversation_id));
create policy "messages: enviar" on public.messages for insert to authenticated
  with check (sender_id = (select auth.uid()) and role = 'user'
              and private.can_access_conversation(conversation_id));
create policy "messages: editar propio" on public.messages for update to authenticated
  using (sender_id = (select auth.uid())) with check (sender_id = (select auth.uid()));
create policy "messages: moderar en aula" on public.messages for update to authenticated
  using (exists (select 1 from public.conversations c
                 where c.id = conversation_id and c.kind = 'classroom'
                   and private.can_teach_classroom(c.classroom_id)))
  with check (exists (select 1 from public.conversations c
                 where c.id = conversation_id and c.kind = 'classroom'
                   and private.can_teach_classroom(c.classroom_id)));

-- Realtime para el chat (respeta RLS).
alter publication supabase_realtime add table public.messages;

-- ───────────────────────────── 7. Storage ────────────────────────────────────
insert into storage.buckets (id, name, public, file_size_limit)
values ('materials', 'materials', false, 524288000),   -- 500 MB
       ('avatars',   'avatars',   true,  5242880)      -- 5 MB
on conflict (id) do nothing;

-- materials: ruta {subject_id}/{material_id}/{archivo}; primero se crea la fila en materials.
create policy "materials bucket: leer" on storage.objects for select to authenticated
  using (bucket_id = 'materials' and private.can_view_material(((storage.foldername(name))[2])::uuid));
create policy "materials bucket: subir" on storage.objects for insert to authenticated
  with check (bucket_id = 'materials' and private.can_edit_material(((storage.foldername(name))[2])::uuid));
create policy "materials bucket: reemplazar" on storage.objects for update to authenticated
  using (bucket_id = 'materials' and private.can_edit_material(((storage.foldername(name))[2])::uuid));
create policy "materials bucket: borrar" on storage.objects for delete to authenticated
  using (bucket_id = 'materials' and private.can_edit_material(((storage.foldername(name))[2])::uuid));

-- avatars: ruta {user_id}/{archivo}
create policy "avatars: subir propio" on storage.objects for insert to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "avatars: reemplazar propio" on storage.objects for update to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "avatars: borrar propio" on storage.objects for delete to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);

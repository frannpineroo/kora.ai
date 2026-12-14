-- Esquema inicial de kora.ai
-- Materias/temas personales, materiales (PDF, docs, videos) con su resumen,
-- aulas públicas de profesores/universidades y chat por aula.

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- Perfiles
-- ---------------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text,
  avatar_url text,
  created_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

create policy "profiles: lectura para usuarios autenticados"
  on public.profiles for select to authenticated using (true);
create policy "profiles: cada uno edita el suyo"
  on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

-- Crea el perfil al registrarse.
create function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name, avatar_url)
  values (
    new.id,
    new.raw_user_meta_data ->> 'full_name',
    new.raw_user_meta_data ->> 'avatar_url'
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- Materias y temas (por usuario)
-- ---------------------------------------------------------------------------
create table public.subjects (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  name text not null,
  color text,
  created_at timestamptz not null default now()
);

create table public.topics (
  id uuid primary key default gen_random_uuid(),
  subject_id uuid not null references public.subjects (id) on delete cascade,
  owner_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  name text not null,
  position int not null default 0,
  created_at timestamptz not null default now()
);

create index on public.subjects (owner_id);
create index on public.topics (subject_id);

alter table public.subjects enable row level security;
alter table public.topics enable row level security;

create policy "subjects: dueño" on public.subjects for all to authenticated
  using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy "topics: dueño" on public.topics for all to authenticated
  using (owner_id = auth.uid()) with check (owner_id = auth.uid());

-- ---------------------------------------------------------------------------
-- Aulas (profesores / universidades)
-- ---------------------------------------------------------------------------
create type public.classroom_role as enum ('teacher', 'student');

create table public.classrooms (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  description text,
  institution text,
  is_public boolean not null default false,
  join_code text not null unique default encode(gen_random_bytes(4), 'hex'),
  created_by uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now()
);

create table public.classroom_members (
  classroom_id uuid not null references public.classrooms (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  role public.classroom_role not null default 'student',
  joined_at timestamptz not null default now(),
  primary key (classroom_id, user_id)
);

create index on public.classroom_members (user_id);

-- Helpers security definer para evitar recursión en las políticas.
create function public.is_classroom_member(cid uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.classroom_members
    where classroom_id = cid and user_id = auth.uid()
  );
$$;

create function public.is_classroom_teacher(cid uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.classroom_members
    where classroom_id = cid and user_id = auth.uid() and role = 'teacher'
  );
$$;

-- Quien crea el aula queda como profesor.
create function public.handle_new_classroom()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.classroom_members (classroom_id, user_id, role)
  values (new.id, new.created_by, 'teacher');
  return new;
end;
$$;

create trigger on_classroom_created
  after insert on public.classrooms
  for each row execute function public.handle_new_classroom();

alter table public.classrooms enable row level security;
alter table public.classroom_members enable row level security;

create policy "classrooms: públicas o miembros" on public.classrooms
  for select to authenticated
  using (is_public or public.is_classroom_member(id));
create policy "classrooms: crear" on public.classrooms
  for insert to authenticated with check (created_by = auth.uid());
create policy "classrooms: profesores editan" on public.classrooms
  for update to authenticated using (public.is_classroom_teacher(id));
create policy "classrooms: profesores borran" on public.classrooms
  for delete to authenticated using (public.is_classroom_teacher(id));

create policy "members: ver miembros de mis aulas" on public.classroom_members
  for select to authenticated using (public.is_classroom_member(classroom_id));
-- Unirse como alumno a un aula pública. Las privadas se unen por join_code
-- desde una función del servidor (pendiente).
create policy "members: unirse a aula pública" on public.classroom_members
  for insert to authenticated
  with check (
    user_id = auth.uid() and role = 'student'
    and exists (select 1 from public.classrooms c where c.id = classroom_id and c.is_public)
  );
create policy "members: profesores gestionan" on public.classroom_members
  for all to authenticated
  using (public.is_classroom_teacher(classroom_id))
  with check (public.is_classroom_teacher(classroom_id));
create policy "members: salir" on public.classroom_members
  for delete to authenticated using (user_id = auth.uid());

-- ---------------------------------------------------------------------------
-- Materiales (PDF, docs, videos...) y sus resúmenes
-- ---------------------------------------------------------------------------
create type public.material_kind as enum ('pdf', 'doc', 'video', 'link', 'note');
create type public.material_status as enum ('pending', 'processing', 'ready', 'failed');

create table public.materials (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  topic_id uuid references public.topics (id) on delete set null,
  classroom_id uuid references public.classrooms (id) on delete cascade,
  kind public.material_kind not null,
  title text not null,
  storage_path text,
  source_url text,
  status public.material_status not null default 'pending',
  summary text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index on public.materials (owner_id);
create index on public.materials (topic_id);
create index on public.materials (classroom_id);

alter table public.materials enable row level security;

create policy "materials: dueño" on public.materials for all to authenticated
  using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy "materials: miembros del aula leen" on public.materials
  for select to authenticated
  using (classroom_id is not null and public.is_classroom_member(classroom_id));
create policy "materials: profesores publican en su aula" on public.materials
  for insert to authenticated
  with check (
    owner_id = auth.uid()
    and (classroom_id is null or public.is_classroom_teacher(classroom_id))
  );

-- Bucket privado para los archivos. Ruta: <user_id>/<archivo>
insert into storage.buckets (id, name, public)
values ('materials', 'materials', false)
on conflict (id) do nothing;

create policy "storage materials: dueño"
  on storage.objects for all to authenticated
  using (bucket_id = 'materials' and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id = 'materials' and (storage.foldername(name))[1] = auth.uid()::text);

-- ---------------------------------------------------------------------------
-- Chat por aula (realtime)
-- ---------------------------------------------------------------------------
create table public.messages (
  id uuid primary key default gen_random_uuid(),
  classroom_id uuid not null references public.classrooms (id) on delete cascade,
  sender_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  body text not null check (length(body) between 1 and 4000),
  created_at timestamptz not null default now()
);

create index on public.messages (classroom_id, created_at);

alter table public.messages enable row level security;

create policy "messages: miembros leen" on public.messages
  for select to authenticated using (public.is_classroom_member(classroom_id));
create policy "messages: miembros escriben" on public.messages
  for insert to authenticated
  with check (sender_id = auth.uid() and public.is_classroom_member(classroom_id));

alter publication supabase_realtime add table public.messages;

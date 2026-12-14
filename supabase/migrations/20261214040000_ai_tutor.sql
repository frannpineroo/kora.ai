-- kora.ai · consultas con IA (tutor por materia).
-- Los fragmentos de cada PDF (material_chunks) ya se guardan al resumir. Acá:
--  1. búsqueda por palabras (tsvector) para combinar con la búsqueda por significado (embedding);
--  2. public.match_material_chunks: búsqueda híbrida dentro de una materia (o un tema), con RLS;
--  3. public.subject_chat_readiness: cuántos PDFs de la materia ya se pueden consultar.
-- Los embeddings los completa el backend (gemini-embedding-2, 1536 dimensiones).

-- ───────────────────────────── 1. Búsqueda por palabras ──────────────────────
alter table public.material_chunks
  add column fts tsvector generated always as (to_tsvector('spanish', content)) stored;
create index material_chunks_fts_idx on public.material_chunks using gin (fts);

-- Para encontrar rápido los fragmentos que todavía no tienen embedding.
create index material_chunks_pending_idx on public.material_chunks (subject_id, id) where embedding is null;

-- ───────────────────────────── 2. Búsqueda híbrida ───────────────────────────
-- Combina los mejores fragmentos por significado y por palabras con Reciprocal Rank Fusion.
-- security invoker: solo devuelve fragmentos de materiales que la persona puede ver (RLS).
-- p_query_embedding puede ser null (si falló el embedding): queda solo la búsqueda por palabras.
create function public.match_material_chunks(
  p_subject         uuid,
  p_query           text,
  p_query_embedding extensions.vector(1536) default null,
  p_topic           uuid default null,
  p_count           int default 8
)
returns table (
  id             bigint,
  material_id    uuid,
  material_title text,
  topic_id       uuid,
  page           int,
  content        text,
  similarity     double precision,
  score          double precision
)
language sql stable security invoker set search_path = '' as $$
  with scope as materialized (
    -- Pocas filas por materia: búsqueda exacta, sin depender del índice HNSW global.
    select c.id, c.material_id, m.title, m.topic_id, c.page, c.content, c.embedding, c.fts
    from public.material_chunks c
    join public.materials m on m.id = c.material_id
    where c.subject_id = p_subject
      and (p_topic is null or m.topic_id = p_topic)
  ),
  sem as (
    select s.id,
           1 - (s.embedding operator(extensions.<=>) p_query_embedding) as similarity,
           row_number() over (order by s.embedding operator(extensions.<=>) p_query_embedding) as r
    from scope s
    where p_query_embedding is not null and s.embedding is not null
    order by s.embedding operator(extensions.<=>) p_query_embedding
    limit 30
  ),
  q as (
    -- Cualquier palabra de la pregunta (OR), sin las palabras vacías del español.
    select nullif(replace(plainto_tsquery('spanish', p_query)::text, '&', '|'), '')::tsquery as tsq
  ),
  kw as (
    select s.id, row_number() over (order by ts_rank_cd(s.fts, q.tsq) desc) as r
    from scope s, q
    where q.tsq is not null and s.fts @@ q.tsq
    order by ts_rank_cd(s.fts, q.tsq) desc
    limit 30
  )
  select s.id, s.material_id, s.title, s.topic_id, s.page, s.content,
         sem.similarity,
         coalesce(1.0 / (60 + sem.r), 0) + coalesce(1.0 / (60 + kw.r), 0) as score
  from scope s
  left join sem on sem.id = s.id
  left join kw on kw.id = s.id
  where sem.id is not null or kw.id is not null
  order by score desc
  limit least(greatest(p_count, 1), 20)
$$;

revoke execute on function public.match_material_chunks(uuid, text, extensions.vector, uuid, int) from public, anon;
grant execute on function public.match_material_chunks(uuid, text, extensions.vector, uuid, int) to authenticated, service_role;

-- ───────────────────────────── 3. ¿Qué se puede consultar? ───────────────────
-- Por cada PDF de la materia: cuántos fragmentos tiene y cuántos ya tienen embedding.
create function public.subject_chat_readiness(p_subject uuid)
returns table (
  material_id uuid,
  title       text,
  topic_id    uuid,
  status      public.processing_status,
  chunks      int,
  embedded    int
)
language sql stable security invoker set search_path = '' as $$
  select m.id, m.title, m.topic_id, m.status,
         count(c.id)::int,
         count(c.id) filter (where c.embedding is not null)::int
  from public.materials m
  left join public.material_chunks c on c.material_id = m.id
  where m.subject_id = p_subject and m.kind = 'pdf'
  group by m.id
  order by m.created_at
$$;

revoke execute on function public.subject_chat_readiness(uuid) from public, anon;
grant execute on function public.subject_chat_readiness(uuid) to authenticated, service_role;

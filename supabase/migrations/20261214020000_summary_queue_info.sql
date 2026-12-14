-- kora.ai · estado de la cola visible para el dueño del resumen.
-- La app muestra "en cola (N antes)", "reintentando (intento 2 de 3)" y el último error,
-- sin exponer el esquema private.

create function public.summary_queue_info(p_outputs uuid[])
returns table (
  ai_output_id uuid,
  job_status   text,
  attempts     int,
  max_attempts int,
  run_after    timestamptz,
  last_error   text,
  ahead        int
)
language sql stable security definer set search_path = '' as $$
  select distinct on (j.ai_output_id)
    j.ai_output_id,
    j.status::text,
    j.attempts,
    j.max_attempts,
    j.run_after,
    j.last_error,
    (select count(*)::int from private.ai_jobs q
      where q.id <> j.id
        and (q.status = 'running'
             or (q.status = 'queued' and q.run_after <= greatest(j.run_after, now()))))
  from private.ai_jobs j
  join public.ai_outputs o on o.id = j.ai_output_id
  where j.ai_output_id = any (p_outputs)
    and o.owner_id = (select auth.uid())
  order by j.ai_output_id, j.created_at desc
$$;

revoke execute on function public.summary_queue_info(uuid[]) from public, anon;
grant execute on function public.summary_queue_info(uuid[]) to authenticated;

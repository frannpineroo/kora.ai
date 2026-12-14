-- kora.ai · idioma de la web y de los resúmenes.
-- profiles.locale ya existía ('es' por defecto). Ahora:
--   * solo acepta los idiomas de la web (en, es),
--   * el alta de usuario guarda el idioma con el que se registró (options.data.locale),
--   * profiles.summary_language: en qué idioma se escriben los resúmenes nuevos.
--     'auto' = el mismo idioma del material (lo que hacía hasta ahora).

alter table public.profiles
  add constraint profiles_locale_check check (locale in ('en', 'es'));

alter table public.profiles
  add column summary_language text not null default 'auto'
    constraint profiles_summary_language_check check (summary_language in ('auto', 'en', 'es'));

create or replace function private.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_locale text := new.raw_user_meta_data ->> 'locale';
begin
  insert into public.profiles (id, full_name, avatar_url, account_type, locale)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name', ''),
    new.raw_user_meta_data ->> 'avatar_url',
    coalesce((new.raw_user_meta_data ->> 'account_type')::public.account_type, 'self_learner'),
    case when v_locale in ('en', 'es') then v_locale else 'es' end
  );
  return new;
end $$;

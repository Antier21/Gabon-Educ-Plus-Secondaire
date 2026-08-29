-- Gabon Éduc+ Secondaire — inscription atomique avec niveaux réellement ouverts

create or replace function public.register_secondary_school_from_onboarding(
  school_name text,
  requested_school_type text,
  requested_school_sector text,
  requested_level_codes text[],
  registration_number text default '',
  province_name text default 'Estuaire',
  city_name text default 'Libreville',
  school_address text default '',
  school_phone text default '',
  school_email text default '',
  academic_year_label text default '2026-2027'
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  current_user_id uuid := auth.uid();
  created_school_id uuid;
  created_year_id uuid;
  normalized_sector text := coalesce(nullif(trim(requested_school_sector), ''), 'private');
  generated_slug text;
  level_code text;
  selected_level_codes text[];
  allowed_level_codes constant text[] := array['6e','5e','4e','3e','2nde','1re','Terminale'];
  year_start integer;
begin
  if current_user_id is null then
    raise exception 'Utilisateur non connecté.';
  end if;

  if trim(coalesce(school_name, '')) = '' then
    raise exception 'Le nom de l’établissement est obligatoire.';
  end if;

  if coalesce(nullif(trim(requested_school_type), ''), 'complex_school') <> 'complex_school' then
    raise exception 'Le profil secondaire attendu est complex_school.';
  end if;

  if normalized_sector not in ('public','private') then
    raise exception 'Secteur d’établissement non pris en charge : %', normalized_sector;
  end if;

  if requested_level_codes is null
     or cardinality(requested_level_codes) = 0
     or exists (
       select 1
       from unnest(requested_level_codes) as requested(code)
       where requested.code is null or not (requested.code = any(allowed_level_codes))
     ) then
    raise exception 'Sélection de niveaux secondaire invalide.';
  end if;

  select array_agg(allowed.code order by allowed.position)
  into selected_level_codes
  from unnest(allowed_level_codes) with ordinality as allowed(code, position)
  where allowed.code = any(requested_level_codes);

  generated_slug := regexp_replace(lower(trim(school_name)), '[^a-z0-9]+', '-', 'g');
  generated_slug := trim(both '-' from generated_slug);
  if generated_slug = '' then generated_slug := 'etablissement'; end if;
  generated_slug := generated_slug || '-' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 8);

  insert into public.schools(
    name, slug, school_type, school_sector, registration_number,
    province, city, address, phone, email, is_active
  ) values (
    trim(school_name), generated_slug, 'complex_school', normalized_sector,
    nullif(trim(coalesce(registration_number, '')), ''),
    nullif(trim(coalesce(province_name, '')), ''),
    nullif(trim(coalesce(city_name, '')), ''),
    nullif(trim(coalesce(school_address, '')), ''),
    nullif(trim(coalesce(school_phone, '')), ''),
    nullif(trim(coalesce(school_email, '')), ''),
    true
  ) returning id into created_school_id;

  insert into public.school_memberships(school_id, user_id, role, status, invitation_status)
  values (created_school_id, current_user_id, 'headmaster'::public.user_role, 'active', 'accepted')
  on conflict do nothing;

  insert into public.school_memberships(school_id, user_id, role, status, invitation_status)
  values (created_school_id, current_user_id, 'school_admin'::public.user_role, 'active', 'accepted')
  on conflict do nothing;

  begin
    year_start := nullif(split_part(coalesce(academic_year_label, ''), '-', 1), '')::integer;
  exception when others then
    year_start := null;
  end;
  if year_start is null then year_start := extract(year from current_date)::integer; end if;

  insert into public.academic_years(school_id, label, starts_on, ends_on, is_current, is_archived)
  values (
    created_school_id,
    coalesce(nullif(trim(academic_year_label), ''), year_start::text || '-' || (year_start + 1)::text),
    make_date(year_start, 9, 1),
    make_date(year_start + 1, 7, 31),
    true,
    false
  ) returning id into created_year_id;

  insert into public.school_periods(school_id, academic_year_id, label, period_kind, is_active)
  values
    (created_school_id, created_year_id, 'Trimestre 1', 'trimester', true),
    (created_school_id, created_year_id, 'Trimestre 2', 'trimester', false),
    (created_school_id, created_year_id, 'Trimestre 3', 'trimester', false)
  on conflict do nothing;

  foreach level_code in array selected_level_codes loop
    insert into public.school_levels(school_id, code, label, cycle, is_active)
    values (created_school_id, level_code, level_code, public.level_cycle_from_code(level_code), true)
    on conflict do nothing;
  end loop;

  return created_school_id;
end;
$$;

revoke all on function public.register_secondary_school_from_onboarding(text,text,text,text[],text,text,text,text,text,text,text)
from public, anon, authenticated;
grant execute on function public.register_secondary_school_from_onboarding(text,text,text,text[],text,text,text,text,text,text,text)
to authenticated;

comment on function public.register_secondary_school_from_onboarding(text,text,text,text[],text,text,text,text,text,text,text)
is 'Crée atomiquement un établissement secondaire unique et uniquement les niveaux 6e à Terminale sélectionnés.';

notify pgrst, 'reload schema';

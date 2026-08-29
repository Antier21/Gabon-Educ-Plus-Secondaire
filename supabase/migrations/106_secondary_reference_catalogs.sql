-- Gabon Éduc+ Secondaire — catalogue de référence par établissement

create or replace function public.install_secondary_subject_catalog(
  target_school_id uuid,
  actor_id uuid
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  conflicting_count bigint;
begin
  if not exists (select 1 from public.schools where id = target_school_id and is_active) then
    raise exception 'Catalogue secondaire impossible : établissement actif introuvable (%).', target_school_id;
  end if;
  if not exists (select 1 from public.profiles where id = actor_id and is_active) then
    raise exception 'Catalogue secondaire impossible : responsable actif introuvable (%).', actor_id;
  end if;
  if not exists (
    select 1 from public.school_memberships
    where school_id = target_school_id and user_id = actor_id
      and role in ('headmaster', 'school_admin', 'academic_director')
      and status = 'active' and invitation_status = 'accepted'
  ) then
    raise exception 'Catalogue secondaire impossible : le créateur n’est pas un responsable actif et accepté.';
  end if;

  select count(*) into conflicting_count
  from public.school_subjects existing
  join (values
    ('FRA','Français'), ('MAT','Mathématiques'), ('ANG','Anglais'),
    ('HIS-GEO','Histoire-Géographie'), ('CIV','Instruction civique'), ('SVT','SVT'),
    ('PHY-CHI','Physique-Chimie'), ('EPS','Éducation physique et sportive'),
    ('ESP','Espagnol'), ('PHI','Philosophie')
  ) catalog(code, label) on catalog.code = existing.code
  where existing.school_id = target_school_id and existing.label <> catalog.label;
  if conflicting_count > 0 then
    raise exception 'Catalogue secondaire interrompu : % code(s) de référence portent un autre libellé.', conflicting_count;
  end if;

  insert into public.school_subjects(
    school_id, code, label, coefficient, weekly_hours, category,
    bulletin_order, is_active, created_by
  )
  select target_school_id, catalog.code, catalog.label, 1, 0, catalog.category,
         catalog.position, true, actor_id
  from (values
    ('FRA','Français','Langues',10), ('MAT','Mathématiques','Sciences',20),
    ('ANG','Anglais','Langues',30), ('HIS-GEO','Histoire-Géographie','Sciences humaines',40),
    ('CIV','Instruction civique','Sciences humaines',50), ('SVT','SVT','Sciences',60),
    ('PHY-CHI','Physique-Chimie','Sciences',70),
    ('EPS','Éducation physique et sportive','Éducation physique',80),
    ('ESP','Espagnol','Langues',90), ('PHI','Philosophie','Sciences humaines',100)
  ) catalog(code, label, category, position)
  on conflict (school_id, code) do nothing;
end;
$$;

revoke all on function public.install_secondary_subject_catalog(uuid,uuid)
from public, anon, authenticated;

do $$
declare
  school record;
  responsible_id uuid;
begin
  for school in
    select id from public.schools
    where is_active and school_type in ('complex_school','middle_school','high_school','secondary','college','collège','lycee','lycée')
    order by id
  loop
    select membership.user_id into responsible_id
    from public.school_memberships membership
    join public.profiles profile on profile.id = membership.user_id and profile.is_active
    where membership.school_id = school.id
      and membership.role in ('headmaster', 'school_admin', 'academic_director')
      and membership.status = 'active' and membership.invitation_status = 'accepted'
    order by case membership.role when 'headmaster' then 1 when 'school_admin' then 2 else 3 end,
             membership.created_at, membership.user_id
    limit 1;
    if responsible_id is null then
      raise exception 'Migration 106 interrompue : aucun responsable actif et accepté pour l’établissement secondaire %.', school.id;
    end if;
    perform public.install_secondary_subject_catalog(school.id, responsible_id);
  end loop;
end;
$$;

create or replace function public.register_secondary_school_from_onboarding(
  school_name text, requested_school_type text, requested_school_sector text,
  requested_level_codes text[], registration_number text default '',
  province_name text default 'Estuaire', city_name text default 'Libreville',
  school_address text default '', school_phone text default '', school_email text default '',
  academic_year_label text default '2026-2027'
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  current_user_id uuid := auth.uid(); created_school_id uuid; created_year_id uuid;
  normalized_sector text := coalesce(nullif(trim(requested_school_sector), ''), 'private');
  generated_slug text; level_code text; selected_level_codes text[];
  allowed_level_codes constant text[] := array['6e','5e','4e','3e','2nde','1re','Terminale'];
  year_start integer;
begin
  if current_user_id is null then raise exception 'Utilisateur non connecté.'; end if;
  if trim(coalesce(school_name, '')) = '' then raise exception 'Le nom de l’établissement est obligatoire.'; end if;
  if coalesce(nullif(trim(requested_school_type), ''), 'complex_school') <> 'complex_school' then
    raise exception 'Le profil secondaire attendu est complex_school.';
  end if;
  if normalized_sector not in ('public','private') then
    raise exception 'Secteur d’établissement non pris en charge : %', normalized_sector;
  end if;
  if requested_level_codes is null or cardinality(requested_level_codes) = 0 or exists (
    select 1 from unnest(requested_level_codes) requested(code)
    where requested.code is null or not (requested.code = any(allowed_level_codes))
  ) then raise exception 'Sélection de niveaux secondaire invalide.'; end if;
  select array_agg(allowed.code order by allowed.position) into selected_level_codes
  from unnest(allowed_level_codes) with ordinality allowed(code, position)
  where allowed.code = any(requested_level_codes);

  generated_slug := trim(both '-' from regexp_replace(lower(trim(school_name)), '[^a-z0-9]+', '-', 'g'));
  if generated_slug = '' then generated_slug := 'etablissement'; end if;
  generated_slug := generated_slug || '-' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 8);
  insert into public.schools(name,slug,school_type,school_sector,registration_number,province,city,address,phone,email,is_active)
  values(trim(school_name),generated_slug,'complex_school',normalized_sector,nullif(trim(coalesce(registration_number,'')),''),
    nullif(trim(coalesce(province_name,'')),''),nullif(trim(coalesce(city_name,'')),''),nullif(trim(coalesce(school_address,'')),''),
    nullif(trim(coalesce(school_phone,'')),''),nullif(trim(coalesce(school_email,'')),''),true)
  returning id into created_school_id;
  insert into public.school_memberships(school_id,user_id,role,status,invitation_status)
  values(created_school_id,current_user_id,'headmaster'::public.user_role,'active','accepted') on conflict do nothing;
  insert into public.school_memberships(school_id,user_id,role,status,invitation_status)
  values(created_school_id,current_user_id,'school_admin'::public.user_role,'active','accepted') on conflict do nothing;
  begin year_start := nullif(split_part(coalesce(academic_year_label,''),'-',1),'')::integer;
  exception when others then year_start := null; end;
  if year_start is null then year_start := extract(year from current_date)::integer; end if;
  insert into public.academic_years(school_id,label,starts_on,ends_on,is_current,is_archived)
  values(created_school_id,coalesce(nullif(trim(academic_year_label),''),year_start::text||'-'||(year_start+1)::text),
    make_date(year_start,9,1),make_date(year_start+1,7,31),true,false) returning id into created_year_id;
  insert into public.school_periods(school_id,academic_year_id,label,period_kind,is_active) values
    (created_school_id,created_year_id,'Trimestre 1','trimester',true),
    (created_school_id,created_year_id,'Trimestre 2','trimester',false),
    (created_school_id,created_year_id,'Trimestre 3','trimester',false) on conflict do nothing;
  foreach level_code in array selected_level_codes loop
    insert into public.school_levels(school_id,code,label,cycle,is_active)
    values(created_school_id,level_code,level_code,public.level_cycle_from_code(level_code),true) on conflict do nothing;
  end loop;
  perform public.install_secondary_subject_catalog(created_school_id, current_user_id);
  return created_school_id;
end;
$$;

revoke all on function public.register_secondary_school_from_onboarding(text,text,text,text[],text,text,text,text,text,text,text)
from public, anon, authenticated;
grant execute on function public.register_secondary_school_from_onboarding(text,text,text,text[],text,text,text,text,text,text,text)
to authenticated;
comment on function public.register_secondary_school_from_onboarding(text,text,text,text[],text,text,text,text,text,text,text)
is 'Crée atomiquement un établissement secondaire, ses niveaux sélectionnés et son catalogue de matières.';

notify pgrst, 'reload schema';

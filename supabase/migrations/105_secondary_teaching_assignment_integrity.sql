-- Gabon Éduc+ Secondaire — intégrité des affectations pédagogiques
-- Migration additive : elle refuse de s'installer tant que les données existantes
-- ne satisfont pas les invariants qu'elle va ensuite garantir.

do $$
declare
  unsafe_count bigint;
begin
  lock table public.school_teaching_assignments in share row exclusive mode;

  select count(*) into unsafe_count
  from public.school_teaching_assignments assignment
  left join public.class_groups class_group
    on class_group.id = assignment.class_group_id
   and class_group.school_id = assignment.school_id
   and class_group.academic_year_id = assignment.academic_year_id
  left join public.school_subjects subject
    on subject.id = assignment.school_subject_id
   and subject.school_id = assignment.school_id
   and (subject.is_active or not assignment.is_active)
  left join public.academic_years academic_year
    on academic_year.id = assignment.academic_year_id
   and academic_year.school_id = assignment.school_id
  where class_group.id is null
     or subject.id is null
     or academic_year.id is null
     or (assignment.is_active and not exists (
       select 1 from public.school_memberships membership
       where membership.school_id = assignment.school_id
         and membership.user_id = assignment.teacher_id
         and membership.role in ('teacher', 'head_teacher')
         and membership.status = 'active'
         and membership.invitation_status = 'accepted'
     ));

  if unsafe_count > 0 then
    raise exception 'Migration 105 interrompue : % affectation(s) incohérente(s) (établissement, classe, matière, année ou enseignant).', unsafe_count;
  end if;

  select count(*) into unsafe_count
  from (
    select class_group_id, academic_year_id
    from public.school_teaching_assignments
    where is_active and is_head_teacher
    group by class_group_id, academic_year_id
    having count(*) > 1
  ) duplicates;

  if unsafe_count > 0 then
    raise exception 'Migration 105 interrompue : % classe(s)/année(s) ont plusieurs professeurs principaux actifs.', unsafe_count;
  end if;

  select count(*) into unsafe_count
  from (
    select academic_year_id, class_group_id, school_subject_id, teacher_id
    from public.school_teaching_assignments
    where is_active
    group by academic_year_id, class_group_id, school_subject_id, teacher_id
    having count(*) > 1
  ) duplicates;

  if unsafe_count > 0 then
    raise exception 'Migration 105 interrompue : % affectation(s) active(s) dupliquée(s).', unsafe_count;
  end if;
end;
$$;

create or replace function public.validate_secondary_teaching_assignment()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if not exists (
    select 1 from public.class_groups class_group
    where class_group.id = new.class_group_id
      and class_group.school_id = new.school_id
      and class_group.academic_year_id = new.academic_year_id
  ) then
    raise exception 'La classe ne correspond pas à cet établissement et à cette année scolaire.';
  end if;

  if not exists (
    select 1 from public.school_subjects subject
    where subject.id = new.school_subject_id
      and subject.school_id = new.school_id
      and (subject.is_active or not new.is_active)
  ) then
    raise exception 'La matière ne correspond pas à cet établissement ou est inactive.';
  end if;

  if not exists (
    select 1 from public.academic_years academic_year
    where academic_year.id = new.academic_year_id
      and academic_year.school_id = new.school_id
  ) then
    raise exception 'L''année scolaire ne correspond pas à cet établissement.';
  end if;

  if new.is_active and not exists (
    select 1 from public.school_memberships membership
    where membership.school_id = new.school_id
      and membership.user_id = new.teacher_id
      and membership.role in ('teacher', 'head_teacher')
      and membership.status = 'active'
      and membership.invitation_status = 'accepted'
  ) then
    raise exception 'L''enseignant doit posséder une appartenance active et acceptée dans cet établissement.';
  end if;

  if new.starts_on is not null and new.ends_on is not null and new.ends_on < new.starts_on then
    raise exception 'La date de fin de l''affectation précède sa date de début.';
  end if;

  return new;
end;
$$;

revoke all on function public.validate_secondary_teaching_assignment() from public;
revoke all on function public.validate_secondary_teaching_assignment() from anon;
revoke all on function public.validate_secondary_teaching_assignment() from authenticated;

drop trigger if exists trg_validate_secondary_teaching_assignment on public.school_teaching_assignments;
create trigger trg_validate_secondary_teaching_assignment
before insert or update on public.school_teaching_assignments
for each row execute function public.validate_secondary_teaching_assignment();

-- La contrainte historique bloquait aussi la conservation d'une ligne inactive.
-- Elle est remplacée par une unicité limitée aux affectations actives.
do $$
declare
  constraint_name text;
begin
  select pc.conname into constraint_name
  from pg_constraint as pc
  where pc.conrelid = 'public.school_teaching_assignments'::regclass
    and pc.contype = 'u'
    and (
      select array_agg(pa.attname::text order by key_column.position)
      from unnest(pc.conkey) with ordinality as key_column(attnum, position)
      join pg_attribute as pa
        on pa.attrelid = pc.conrelid and pa.attnum = key_column.attnum
    ) = array['academic_year_id', 'class_group_id', 'school_subject_id', 'teacher_id'];

  if constraint_name is not null then
    execute format('alter table public.school_teaching_assignments drop constraint %I', constraint_name);
  end if;
end;
$$;

create unique index if not exists uq_active_secondary_teaching_assignment
on public.school_teaching_assignments(academic_year_id, class_group_id, school_subject_id, teacher_id)
where is_active;

create unique index if not exists uq_active_class_head_teacher
on public.school_teaching_assignments(academic_year_id, class_group_id)
where is_active and is_head_teacher;

notify pgrst, 'reload schema';

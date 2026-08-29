-- Gabon Éduc+ — vérification centralisée du lien famille-élève
--
-- Les migrations de bulletin 079 et suivantes utilisent is_family_of(uuid)
-- dans leurs politiques RLS. Cette fonction doit donc exister avant elles,
-- notamment lors de l'installation complète sur une base neuve.

create or replace function public.is_family_of(target_student uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.guardian_student_links link
    join public.guardians guardian
      on guardian.id = link.guardian_id
     and guardian.school_id = link.school_id
    join public.student_records student
      on student.id = link.student_id
     and student.school_id = link.school_id
    where student.id = target_student
      and guardian.profile_id = auth.uid()
      and guardian.status = 'active'
  );
$$;

revoke all on function public.is_family_of(uuid) from public;
revoke all on function public.is_family_of(uuid) from anon;
grant execute on function public.is_family_of(uuid) to authenticated;

notify pgrst, 'reload schema';

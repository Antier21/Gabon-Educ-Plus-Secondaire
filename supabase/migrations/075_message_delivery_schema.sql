-- Gabon Éduc+ — socle des campagnes et destinataires de messages
--
-- Les migrations 088 et 089 enrichissent message_recipients. Le schéma
-- initial de la messagerie doit donc exister avant ces deux migrations lors
-- de l'installation complète sur une base neuve. La migration 094 reste
-- idempotente et ajoute ensuite les fonctions, politiques et index définitifs.

create table if not exists public.message_templates (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  name text not null,
  category text not null default 'general',
  body text not null default '',
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (school_id, name)
);

create table if not exists public.message_campaigns (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  title text not null,
  body text not null,
  channel text not null default 'internal',
  audience_kind text not null default 'class',
  class_group_id uuid references public.class_groups(id) on delete set null,
  level_code text,
  status text not null default 'sent',
  publish_to_parent_space boolean not null default true,
  recipient_count integer not null default 0,
  sent_count integer not null default 0,
  priority text not null default 'normal',
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.message_recipients (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.message_campaigns(id) on delete cascade,
  school_id uuid not null references public.schools(id) on delete cascade,
  guardian_id uuid not null references public.guardians(id) on delete cascade,
  student_id uuid not null references public.student_records(id) on delete cascade,
  guardian_name text not null default '',
  student_name text not null default '',
  class_name text not null default '',
  phone text not null default '',
  resolved_body text not null default '',
  status text not null default 'sent',
  failure_reason text,
  sent_at timestamptz,
  sent_channel text,
  delivered_at timestamptz,
  read_at timestamptz,
  acknowledged_at timestamptz,
  created_at timestamptz not null default now()
);

notify pgrst, 'reload schema';

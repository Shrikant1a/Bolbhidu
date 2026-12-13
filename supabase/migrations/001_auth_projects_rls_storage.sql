-- ============================================================================
-- Viral Reel Studio: Auth Profiles, Private Projects, Exports, and Storage RLS
-- ============================================================================

-- 1. User Profiles
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text,
  full_name text,
  creator_handle text,
  avatar_url text,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

alter table public.profiles enable row level security;

create policy "Users can view their own profile"
  on public.profiles for select
  to authenticated
  using ((select auth.uid()) = id);

create policy "Users can insert their own profile"
  on public.profiles for insert
  to authenticated
  with check ((select auth.uid()) = id);

create policy "Users can update their own profile"
  on public.profiles for update
  to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

-- Automatically provision a profile row on user signup
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, full_name, avatar_url)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data ->> 'full_name', split_part(new.email, '@', 1)),
    new.raw_user_meta_data ->> 'avatar_url'
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- 2. Private User Projects
create table if not exists public.projects (
  id text primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  title text not null,
  platform text not null default 'Instagram Reels',
  status text not null default 'Draft',
  duration text not null default '0:00',
  aspect_ratio text not null default '9:16',
  editing_style text,
  viral_score integer not null default 90,
  pipeline jsonb not null default '["Whisper", "XTTS v2", "FFmpeg"]'::jsonb,
  progress integer not null default 0,
  current_step integer not null default 0,
  stage text not null default 'draft',
  last_export_url text,
  last_error text,
  editor_state jsonb,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_projects_user_id_updated
  on public.projects (user_id, updated_at desc);

alter table public.projects enable row level security;

create policy "Users can view their own projects"
  on public.projects for select
  to authenticated
  using ((select auth.uid()) = user_id);

create policy "Users can create their own projects"
  on public.projects for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

create policy "Users can update their own projects"
  on public.projects for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "Users can delete their own projects"
  on public.projects for delete
  to authenticated
  using ((select auth.uid()) = user_id);

-- 3. Private Project Media Assets
create table if not exists public.project_assets (
  id text primary key,
  project_id text not null references public.projects (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  category text not null,
  name text not null,
  file_name text not null,
  storage_path text,
  size_bytes bigint not null default 0,
  mime_type text,
  format text,
  duration_seconds numeric,
  thumbnail_data_url text,
  url text,
  uploaded_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_project_assets_user_project
  on public.project_assets (user_id, project_id);

alter table public.project_assets enable row level security;

create policy "Users can view their own project assets"
  on public.project_assets for select
  to authenticated
  using ((select auth.uid()) = user_id);

create policy "Users can insert their own project assets"
  on public.project_assets for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

create policy "Users can update their own project assets"
  on public.project_assets for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "Users can delete their own project assets"
  on public.project_assets for delete
  to authenticated
  using ((select auth.uid()) = user_id);

-- 4. Private Video Export History
create table if not exists public.exports (
  id text primary key,
  project_id text not null references public.projects (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  file_name text not null,
  project_title text not null,
  platform text not null default 'Instagram Reels',
  resolution text not null default '1080x1920',
  size_bytes bigint not null default 0,
  duration_seconds numeric not null default 0,
  storage_path text,
  export_url text not null,
  status text not null default 'Completed',
  exported_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_exports_user_id_exported_at
  on public.exports (user_id, exported_at desc);

alter table public.exports enable row level security;

create policy "Users can view their own exports"
  on public.exports for select
  to authenticated
  using ((select auth.uid()) = user_id);

create policy "Users can insert their own exports"
  on public.exports for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

create policy "Users can update their own exports"
  on public.exports for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "Users can delete their own exports"
  on public.exports for delete
  to authenticated
  using ((select auth.uid()) = user_id);

-- 5. User-Specific Private Storage Buckets & Policies
insert into storage.buckets (id, name, public)
values
  ('project-media', 'project-media', false),
  ('project-exports', 'project-exports', false)
on conflict (id) do update set public = false;

-- Media bucket policies: path format "<user_id>/<project_id>/<category>/<filename>"
create policy "Users can read their own media objects"
  on storage.objects for select
  to authenticated
  using (
    bucket_id = 'project-media'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy "Users can upload their own media objects"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'project-media'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy "Users can update their own media objects"
  on storage.objects for update
  to authenticated
  using (
    bucket_id = 'project-media'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  )
  with check (
    bucket_id = 'project-media'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy "Users can delete their own media objects"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'project-media'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

-- Exports bucket policies: path format "<user_id>/<project_id>/<filename>"
create policy "Users can read their own export objects"
  on storage.objects for select
  to authenticated
  using (
    bucket_id = 'project-exports'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy "Users can upload their own export objects"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'project-exports'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy "Users can update their own export objects"
  on storage.objects for update
  to authenticated
  using (
    bucket_id = 'project-exports'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  )
  with check (
    bucket_id = 'project-exports'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy "Users can delete their own export objects"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'project-exports'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

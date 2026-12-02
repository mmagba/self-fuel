-- Self Fuel Supabase Schema & Policies
-- Safe to run multiple times (idempotent).

-- 1. Items table
create table if not exists public.items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  type text not null check (type in ('quote', 'image', 'video')),
  content text not null check (char_length(trim(content)) > 0),
  author text,
  tags text[] not null default '{}',
  score integer not null default 20 check (score >= 1 and score <= 100),
  created_at timestamptz not null default now()
);

-- Upgrade existing installations that predate author/tags columns
alter table public.items
  add column if not exists author text,
  add column if not exists tags text[] not null default '{}';

-- Index for fast user feed queries
create index if not exists items_user_created_at_idx
  on public.items (user_id, created_at desc);

-- 2. Row Level Security (RLS)
alter table public.items enable row level security;

drop policy if exists "Users can view their own items" on public.items;
create policy "Users can view their own items"
  on public.items
  for select
  using (auth.uid() = user_id);

drop policy if exists "Users can insert their own items" on public.items;
create policy "Users can insert their own items"
  on public.items
  for insert
  with check (auth.uid() = user_id);

drop policy if exists "Users can update their own items" on public.items;
create policy "Users can update their own items"
  on public.items
  for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users can delete their own items" on public.items;
create policy "Users can delete their own items"
  on public.items
  for delete
  using (auth.uid() = user_id);

-- 3. Optional: Public Storage bucket for direct image uploads
insert into storage.buckets (id, name, public)
values ('motivation-images', 'motivation-images', true)
on conflict (id) do nothing;

drop policy if exists "Public read access for motivation images" on storage.objects;
create policy "Public read access for motivation images"
  on storage.objects
  for select
  using (bucket_id = 'motivation-images');

drop policy if exists "Users can upload images to their own folder" on storage.objects;
create policy "Users can upload images to their own folder"
  on storage.objects
  for insert
  with check (
    bucket_id = 'motivation-images'
    and auth.uid()::text = (storage.foldername(name))[1]
  );

drop policy if exists "Users can delete their own uploaded images" on storage.objects;
create policy "Users can delete their own uploaded images"
  on storage.objects
  for delete
  using (
    bucket_id = 'motivation-images'
    and auth.uid()::text = (storage.foldername(name))[1]
  );

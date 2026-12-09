create schema if not exists private;
grant usage on schema private to authenticated;

create function private.is_school_user()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from auth.users
    where id = auth.uid()
      and email_confirmed_at is not null
      and lower(email) like '%@st.kobedenshi.ac.jp'
      and raw_app_meta_data ->> 'provider' = 'google'
  );
$$;

revoke all on function private.is_school_user() from public;
grant execute on function private.is_school_user() to authenticated;

create table public.posts (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null default auth.uid() references auth.users on delete cascade,
  request_id text not null check (length(request_id) between 1 and 64),
  body text not null check (length(btrim(body)) between 1 and 1000),
  -- shortcut: 写真を投稿と同時に保存・削除するためDBに格納し、容量が増えたら非公開Storageに移す。
  photo text not null check (length(photo) between 4 and 1400000 and photo ~ '^[A-Za-z0-9+/]+={0,2}$'),
  created_at timestamptz not null default now(),
  unique (author_id, request_id)
);
create index posts_timeline_idx on public.posts (created_at desc, id desc);

create table public.post_likes (
  post_id uuid not null references public.posts on delete cascade,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  primary key (post_id, user_id)
);

revoke all on public.posts, public.post_likes from anon, authenticated;
grant select, delete on public.posts, public.post_likes to authenticated;
grant insert (body, photo, request_id) on public.posts to authenticated;
grant insert (post_id) on public.post_likes to authenticated;
alter table public.posts enable row level security;
alter table public.post_likes enable row level security;

create policy posts_read on public.posts for select to authenticated
  using ((select private.is_school_user()));
create policy posts_create on public.posts for insert to authenticated
  with check ((select private.is_school_user()) and author_id = (select auth.uid()));
create policy posts_delete on public.posts for delete to authenticated
  using ((select private.is_school_user()) and author_id = (select auth.uid()));

create policy likes_read on public.post_likes for select to authenticated
  using ((select private.is_school_user()));
create policy likes_create on public.post_likes for insert to authenticated
  with check ((select private.is_school_user()) and user_id = (select auth.uid()));
create policy likes_delete on public.post_likes for delete to authenticated
  using ((select private.is_school_user()) and user_id = (select auth.uid()));

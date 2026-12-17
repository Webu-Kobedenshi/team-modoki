begin;

create table public.post_request_cancellations (
  author_id uuid not null references auth.users on delete cascade,
  request_id text not null check (length(request_id) between 1 and 64),
  cancelled_at timestamptz not null default now(),
  primary key (author_id, request_id)
);
alter table public.post_request_cancellations enable row level security;
revoke all on public.post_request_cancellations from public, anon, authenticated;

create function private.lock_post_request(author uuid, request text)
returns void language sql security definer set search_path = '' as $$
  select pg_advisory_xact_lock(hashtextextended(author::text || ':' || request, 0));
$$;
revoke all on function private.lock_post_request(uuid, text) from public, anon, authenticated;

create function private.guard_post_request()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform private.lock_post_request(new.author_id, new.request_id);
  if exists (select from public.post_request_cancellations c
    where c.author_id = new.author_id and c.request_id = new.request_id) then
    raise exception 'post request was cancelled';
  end if;
  return new;
end;
$$;
revoke all on function private.guard_post_request() from public, anon, authenticated;
create trigger posts_guard_request before insert on public.posts
  for each row execute function private.guard_post_request();

create function public.abandon_post_request(request text)
returns text language plpgsql security definer set search_path = '' as $$
declare author uuid := auth.uid();
begin
  if author is null or request is null or request !~ '^[a-z0-9-]{1,64}$' then
    raise exception 'invalid post request';
  end if;
  if not private.is_school_user() then raise exception 'not authorized'; end if;
  perform private.lock_post_request(author, request);
  if exists (select from public.posts p where p.author_id = author and p.request_id = request) then
    return 'published';
  end if;
  insert into public.post_request_cancellations(author_id, request_id)
    values (author, request) on conflict do nothing;
  return 'cancelled';
end;
$$;
revoke all on function public.abandon_post_request(text) from public, anon;
grant execute on function public.abandon_post_request(text) to authenticated;

create function private.may_remove_post_photo(path text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select from public.post_request_cancellations c
    where c.author_id = auth.uid()
      and path = c.author_id::text || '/' || c.request_id || '.jpg');
$$;
revoke all on function private.may_remove_post_photo(text) from public;
grant execute on function private.may_remove_post_photo(text) to authenticated;

drop policy post_photos_remove on storage.objects;
create policy post_photos_remove on storage.objects for delete to authenticated
  using (bucket_id = 'post-photos' and (select private.is_school_user())
    and owner_id = (select auth.uid())::text
    and private.may_remove_post_photo(storage.objects.name));

create function private.guard_post_photo_upload()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  path_parts text[] := regexp_match(new.name,
    '^([a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12})/([a-z0-9-]{1,64})[.]jpg$');
begin
  if path_parts is null then return new; end if;

  -- Storage can finalize the object after its caller-policy check has completed.
  perform private.lock_post_request(path_parts[1]::uuid, path_parts[2]);
  if exists (select from public.post_request_cancellations c
    where c.author_id = path_parts[1]::uuid and c.request_id = path_parts[2]) then
    raise exception 'post request was cancelled';
  end if;
  if exists (select from public.posts p where p.photo_path = new.name) then
    raise exception 'published post photo is immutable';
  end if;
  return new;
end;
$$;

revoke all on function private.guard_post_photo_upload() from public, anon, authenticated;

create trigger post_photos_guard_upload before insert on storage.objects
  for each row when (new.bucket_id = 'post-photos')
  execute function private.guard_post_photo_upload();

create function private.guard_post_photo_update()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  path_parts text[];
begin
  if new.bucket_id is distinct from old.bucket_id or new.name is distinct from old.name then
    raise exception 'post photo objects cannot be moved';
  end if;

  path_parts := regexp_match(old.name,
    '^([a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12})/([a-z0-9-]{1,64})[.]jpg$');
  if path_parts is not null then
    perform private.lock_post_request(path_parts[1]::uuid, path_parts[2]);
    if exists (select from public.posts p where p.photo_path = old.name) then
      raise exception 'published post photo is immutable';
    end if;
  end if;
  return new;
end;
$$;
revoke all on function private.guard_post_photo_update() from public, anon, authenticated;

create trigger post_photos_guard_update before update on storage.objects
  for each row when (old.bucket_id = 'post-photos' or new.bucket_id = 'post-photos')
  execute function private.guard_post_photo_update();

create function public.delete_post_request(request text)
returns text language plpgsql security definer set search_path = '' as $$
declare author uuid := auth.uid();
begin
  if author is null or request is null or length(request) not between 1 and 64 then
    raise exception 'invalid post request';
  end if;
  if not private.is_school_user() then raise exception 'not authorized'; end if;
  perform private.lock_post_request(author, request);
  delete from public.posts p where p.author_id = author and p.request_id = request;
  insert into public.post_request_cancellations(author_id, request_id)
    values (author, request) on conflict do nothing;
  return 'deleted';
end;
$$;
revoke all on function public.delete_post_request(text) from public, anon;
grant execute on function public.delete_post_request(text) to authenticated;

commit;

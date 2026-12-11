begin;

create or replace function private.guard_post_photo_upload()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  path_parts text[] := regexp_match(new.name,
    '^([a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12})/([a-z0-9-]{1,64})[.]jpg$');
begin
  if path_parts is null then return new; end if;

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

commit;

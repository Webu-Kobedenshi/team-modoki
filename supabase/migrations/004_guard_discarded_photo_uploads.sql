begin;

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
  return new;
end;
$$;
revoke all on function private.guard_post_photo_upload() from public, anon, authenticated;

create trigger post_photos_guard_upload before insert on storage.objects
  for each row when (new.bucket_id = 'post-photos')
  execute function private.guard_post_photo_upload();

commit;

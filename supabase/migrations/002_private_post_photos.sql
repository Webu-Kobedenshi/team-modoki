begin;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('post-photos', 'post-photos', false, 1050000, array['image/jpeg']);

alter table public.posts
  alter column photo drop not null,
  add column photo_path text unique,
  add constraint posts_photo_source check (num_nonnulls(photo, photo_path) = 1),
  add constraint posts_photo_path check (
    photo_path is null or (photo_path = author_id::text || '/' || request_id || '.jpg'
      and request_id ~ '^[a-z0-9-]+$')
  );

create function private.owns_post_photo(path text)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select from storage.objects
    where bucket_id = 'post-photos' and name = path and owner_id = auth.uid()::text
  );
$$;

revoke all on function private.owns_post_photo(text) from public;
grant execute on function private.owns_post_photo(text) to authenticated;

revoke insert (photo) on public.posts from authenticated;
grant insert (photo_path) on public.posts to authenticated;

alter policy posts_create on public.posts with check (
  (select private.is_school_user()) and author_id = (select auth.uid())
  and photo_path is not null and private.owns_post_photo(photo_path)
);

create policy post_photos_upload on storage.objects for insert to authenticated
  with check (bucket_id = 'post-photos' and (select private.is_school_user())
    and (storage.foldername(name)) = array[(select auth.uid())::text]
    and storage.filename(name) ~ '^[a-z0-9-]{1,64}[.]jpg$');

create policy post_photos_read on storage.objects for select to authenticated
  using (bucket_id = 'post-photos' and (select private.is_school_user())
    and (owner_id = (select auth.uid())::text
      or exists (select from public.posts where photo_path = storage.objects.name)));

create policy post_photos_remove on storage.objects for delete to authenticated
  using (bucket_id = 'post-photos' and (select private.is_school_user())
    and owner_id = (select auth.uid())::text
    and not exists (select from public.posts where photo_path = storage.objects.name));

commit;

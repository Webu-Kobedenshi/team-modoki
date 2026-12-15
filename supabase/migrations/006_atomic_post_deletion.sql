begin;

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

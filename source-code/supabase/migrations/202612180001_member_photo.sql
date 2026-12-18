-- Optional profile photo. Each member sets only their own (the existing
-- profiles_own_name policy); factory administrators see their team's photos.
begin;
alter table public.profiles add column photo text check(
 length(photo)<=200000 and photo ~ '^data:image/jpeg;base64,/9j/[A-Za-z0-9+/]*={0,2}$'
);
grant update(photo) on public.profiles to authenticated;

-- Separate from list_business_members: other screens load that list often and do not need images.
create function public.list_business_member_photos(p_workspace uuid) returns table(user_id uuid,photo text)
 language sql stable security definer set search_path='' as $$
 select p.id,p.photo from public.list_business_members(p_workspace) m
 join public.profiles p on p.id=m.user_id where p.photo is not null;
$$;
revoke all on function public.list_business_member_photos(uuid) from public,anon;
grant execute on function public.list_business_member_photos(uuid) to authenticated;
commit;

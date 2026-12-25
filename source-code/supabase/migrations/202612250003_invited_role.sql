-- A person can ask for access first and be invited by email after that. Approving the
-- request then gave the operator's role and left the invitation waiting for good. Now the
-- approval gives the invited role and uses the invitation up, as the factory code does.
begin;

create or replace function public.review_business_join_request(p_workspace uuid, p_user uuid, p_approve boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare invited_role text;
begin
  if not private.business_member(p_workspace, true) then
    raise exception 'Business administrator required' using errcode = '42501';
  end if;
  if p_approve is null then raise exception 'Invalid decision'; end if;
  update public.business_join_requests set status = case when p_approve then 'approved' else 'declined' end
  where workspace_id = p_workspace and user_id = p_user and status = 'pending';
  if not found then raise exception 'Pending request not found'; end if;
  if p_approve then
    delete from public.business_invites i using auth.users u
    where u.id = p_user and u.email_confirmed_at is not null
      and i.workspace_id = p_workspace and i.email = lower(u.email)
    returning i.role into invited_role;
    insert into public.business_members(workspace_id, user_id, role)
    values (p_workspace, p_user, coalesce(invited_role, 'operator')) on conflict do nothing;
  end if;
  insert into public.audit_events(actor_id, action, entity_id, details)
  values (auth.uid(), 'business_join_reviewed', p_workspace, jsonb_build_object('user_id', p_user, 'approved', p_approve));
end $$;

commit;

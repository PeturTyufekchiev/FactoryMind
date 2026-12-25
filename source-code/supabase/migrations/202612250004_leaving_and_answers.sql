-- People can be taken out of a company, an invitation can be withdrawn, and an editor
-- hears what was decided about a proposal.
-- Apply before publishing the matching site build: it calls these functions. Older builds work as before.
begin;

create function public.remove_business_member(p_workspace uuid, p_user uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.business_member(p_workspace, true) then
    raise exception 'Business administrator required' using errcode = '42501';
  end if;
  if p_user = auth.uid() or exists(select 1 from public.business_workspaces where id = p_workspace and owner_id = p_user) then
    raise exception 'Cannot remove yourself or the workspace owner' using errcode = '42501';
  end if;
  if exists(select 1 from public.business_portfolio_access a join public.business_workspaces b on b.owner_id = a.owner_id
            where b.id = p_workspace and a.viewer_id = p_user) then
    raise exception 'Portfolio roles are managed separately' using errcode = '42501';
  end if;
  delete from public.business_members where workspace_id = p_workspace and user_id = p_user;
  if not found then raise exception 'Direct member not found'; end if;
  -- A task given to someone outside the company could not be saved any more. Finished ones keep the name.
  update public.work_orders set assignee_id = null
  where workspace_id = p_workspace and assignee_id = p_user and status not in ('completed', 'cancelled');
  -- An old approval would answer "approved" to someone who is out, and an old invitation would let them back in.
  delete from public.business_join_requests where workspace_id = p_workspace and user_id = p_user;
  delete from public.business_invites i using auth.users u
  where u.id = p_user and i.workspace_id = p_workspace and i.email = lower(u.email);
  delete from public.role_change_notices where workspace_id = p_workspace and user_id = p_user and seen_at is null;
  insert into public.audit_events(actor_id, action, entity_id, details)
  values (auth.uid(), 'business_member_removed', p_workspace, jsonb_build_object('user_id', p_user));
end $$;

create function public.cancel_business_invite(p_workspace uuid, p_email text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.business_member(p_workspace, true) then
    raise exception 'Business administrator required' using errcode = '42501';
  end if;
  delete from public.business_invites where workspace_id = p_workspace and email = lower(trim(p_email));
  if not found then raise exception 'Invitation not found'; end if;
  insert into public.audit_events(actor_id, action, entity_id) values (auth.uid(), 'business_invite_cancelled', p_workspace);
end $$;

-- As in 202612250003, but "no" also takes the invitation back: with it the declined person could still walk in.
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
  delete from public.business_invites i using auth.users u
  where u.id = p_user and u.email_confirmed_at is not null
    and i.workspace_id = p_workspace and i.email = lower(u.email)
  returning i.role into invited_role;
  if p_approve then
    insert into public.business_members(workspace_id, user_id, role)
    values (p_workspace, p_user, coalesce(invited_role, 'operator')) on conflict do nothing;
  end if;
  insert into public.audit_events(actor_id, action, entity_id, details)
  values (auth.uid(), 'business_join_reviewed', p_workspace, jsonb_build_object('user_id', p_user, 'approved', p_approve));
end $$;

-- An editor reads their own baseline proposals, as with the factory profile.
grant select on public.company_baseline_proposals to authenticated;
create policy read_own_baseline_proposals on public.company_baseline_proposals for select to authenticated
  using (author_id = (select auth.uid()) and private.business_member(workspace_id));

alter table public.company_baseline_proposals add column answer_seen_at timestamptz;
alter table public.factory_profile_proposals add column answer_seen_at timestamptz;
-- Answers from before today are not news.
update public.company_baseline_proposals set answer_seen_at = now() where status <> 'pending';
update public.factory_profile_proposals set answer_seen_at = now() where status <> 'pending';
create index company_baseline_unseen_answer on public.company_baseline_proposals(author_id) where answer_seen_at is null;
create index factory_profile_unseen_answer on public.factory_profile_proposals(author_id) where answer_seen_at is null;

create function public.my_proposal_answers()
returns table(id uuid, workspace_id uuid, workspace_name text, kind text, approved boolean)
language sql stable security definer set search_path = '' as $$
  select a.id, a.workspace_id, coalesce(w.profile->>'name', ''), a.kind, a.status = 'approved'
  from (
    select c.id, c.workspace_id, 'baseline' as kind, c.status, c.created_at from public.company_baseline_proposals c
    where c.author_id = (select auth.uid()) and c.answer_seen_at is null and c.status <> 'pending'
    union all
    select f.id, f.workspace_id, 'profile', f.status, f.created_at from public.factory_profile_proposals f
    where f.author_id = (select auth.uid()) and f.answer_seen_at is null and f.status <> 'pending'
  ) a
  join public.business_workspaces w on w.id = a.workspace_id
  where private.business_member(a.workspace_id)
  order by a.created_at;
$$;

create function public.acknowledge_proposal_answer(p_id uuid) returns void
language sql security definer set search_path = '' as $$
  update public.company_baseline_proposals set answer_seen_at = now()
  where id = p_id and author_id = auth.uid() and status <> 'pending' and answer_seen_at is null;
  update public.factory_profile_proposals set answer_seen_at = now()
  where id = p_id and author_id = auth.uid() and status <> 'pending' and answer_seen_at is null;
$$;

revoke all on function public.remove_business_member(uuid, uuid), public.cancel_business_invite(uuid, text),
  public.my_proposal_answers(), public.acknowledge_proposal_answer(uuid) from public, anon;
grant execute on function public.remove_business_member(uuid, uuid), public.cancel_business_invite(uuid, text),
  public.my_proposal_answers(), public.acknowledge_proposal_answer(uuid) to authenticated;

commit;

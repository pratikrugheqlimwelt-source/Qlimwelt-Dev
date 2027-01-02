-- Run only in a confirmed isolated staging project after migrations 001-013.
-- Synthetic fixtures are transaction-scoped and the transaction always rolls back on success.
begin;
insert into auth.users (id,email,raw_user_meta_data) values
 ('a1000000-0000-4000-8000-000000000001','phase10-viewer@example.invalid','{}'),
 ('a1000000-0000-4000-8000-000000000002','phase10-member@example.invalid','{}'),
 ('a1000000-0000-4000-8000-000000000003','phase10-manager@example.invalid','{}'),
 ('a1000000-0000-4000-8000-000000000004','phase10-admin@example.invalid','{}');
insert into public.companies(id,name) values
 ('a2000000-0000-4000-8000-000000000001','Phase10 tenant A'),
 ('a2000000-0000-4000-8000-000000000002','Phase10 tenant B');
insert into public.company_members(company_id,user_id,role) values
 ('a2000000-0000-4000-8000-000000000001','a1000000-0000-4000-8000-000000000001','viewer'),
 ('a2000000-0000-4000-8000-000000000001','a1000000-0000-4000-8000-000000000002','member'),
 ('a2000000-0000-4000-8000-000000000001','a1000000-0000-4000-8000-000000000003','manager'),
 ('a2000000-0000-4000-8000-000000000001','a1000000-0000-4000-8000-000000000004','admin');
insert into public.facilities(id,company_id,name,country) values
 ('phase10-a','a2000000-0000-4000-8000-000000000001','A facility','DE'),
 ('phase10-b','a2000000-0000-4000-8000-000000000002','B facility','DE');
insert into public.reduction_initiatives(id,company_id,name) values
 ('phase10-plan','a2000000-0000-4000-8000-000000000001','Validation plan');
set local role authenticated;
select set_config('request.jwt.claim.sub','a1000000-0000-4000-8000-000000000001',true);
do $$ declare affected int; begin
 if (select count(*) from public.facilities where id in ('phase10-a','phase10-b')) <> 1 then raise exception 'Viewer tenant isolation failed'; end if;
 update public.facilities set name='Viewer must not edit' where id='phase10-a';
 get diagnostics affected=row_count;
 if affected <> 0 then raise exception 'Viewer updated inventory'; end if;
 begin
   insert into public.facilities(id,company_id,name,country) values ('phase10-denied','a2000000-0000-4000-8000-000000000001','denied','DE');
   raise exception 'Viewer inserted inventory';
 exception when insufficient_privilege then null; end;
end $$;
select set_config('request.jwt.claim.sub','a1000000-0000-4000-8000-000000000002',true);
insert into public.facilities(id,company_id,name,country) values ('phase10-member','a2000000-0000-4000-8000-000000000001','Editor facility','DE');
do $$ begin
 begin
   insert into public.facilities(id,company_id,name,country) values ('phase10-denied-b','a2000000-0000-4000-8000-000000000002','denied','DE');
   raise exception 'Cross-tenant insert allowed';
 exception when insufficient_privilege then null; end;
end $$;
insert into public.decision_actions(company_id,initiative_id,measurement_start,measurement_end,baseline_cost_eur,actual_cost_eur,evidence_ref)
 values ('a2000000-0000-4000-8000-000000000001','phase10-plan',current_date-2,current_date-1,100,80,'phase10-evidence');
do $$ begin
 begin
   update public.decision_actions set outcome_reviewed=true where initiative_id='phase10-plan';
   raise exception 'Member reviewed own outcome';
 exception when insufficient_privilege then null; end;
end $$;
select set_config('request.jwt.claim.sub','a1000000-0000-4000-8000-000000000003',true);
update public.decision_actions set outcome_reviewed=true where initiative_id='phase10-plan';
do $$ begin
 if not exists(select 1 from public.decision_actions where initiative_id='phase10-plan' and outcome_reviewed and revision=2) then raise exception 'Manager review failed'; end if;
end $$;
select set_config('request.jwt.claim.sub','a1000000-0000-4000-8000-000000000004',true);
insert into public.company_settings(company_id) values ('a2000000-0000-4000-8000-000000000001');
reset role;

-- Additional launch gate: exercise exposed privileged RPC boundaries in
-- disposable PostgreSQL. This fixture does not use hosted identities or data.
do $phase21$
declare sig text;
begin
  foreach sig in array array[
    'public.accept_team_invite()', 'public.complete_onboarding(jsonb)',
    'public.can_edit_decision_actions(uuid)', 'public.can_edit_workspace_inventory(uuid)',
    'public.is_company_admin(uuid)', 'public.is_company_member(uuid)'
  ] loop
    if has_function_privilege('anon', sig, 'EXECUTE') then
      raise exception 'Anonymous role may execute privileged RPC: %', sig;
    end if;
    if not has_function_privilege('authenticated', sig, 'EXECUTE') then
      raise exception 'Authenticated role cannot execute required RPC: %', sig;
    end if;
  end loop;
  if has_schema_privilege('anon', 'public', 'CREATE') or
     has_schema_privilege('authenticated', 'public', 'CREATE') then
    raise exception 'Untrusted API role can create objects in public schema';
  end if;
end $phase21$;

insert into auth.users(id,email,email_confirmed_at,raw_user_meta_data) values
 ('a1000000-0000-4000-8000-000000000005','phase21-rpc-outsider@example.invalid',now(),'{}'),
 ('a1000000-0000-4000-8000-000000000006','phase21-rpc-invitee@example.invalid',now(),'{}');
insert into public.team_invites(company_id,email,role,invited_by)
values ('a2000000-0000-4000-8000-000000000002',
        'phase21-rpc-invitee@example.invalid','viewer',
        'a1000000-0000-4000-8000-000000000004');

set local role authenticated;
select set_config('request.jwt.claim.sub','a1000000-0000-4000-8000-000000000005',true);
select set_config('request.jwt.claims','{"sub":"a1000000-0000-4000-8000-000000000005","email":"phase21-rpc-outsider@example.invalid","role":"authenticated"}',true);
do $phase21$
begin
  if public.is_company_member('a2000000-0000-4000-8000-000000000002') or
     public.is_company_admin('a2000000-0000-4000-8000-000000000002') or
     public.can_edit_workspace_inventory('a2000000-0000-4000-8000-000000000002') or
     public.can_edit_decision_actions('a2000000-0000-4000-8000-000000000002') then
    raise exception 'Unrelated identity gained tenant privileges';
  end if;
  if exists(select 1 from public.list_company_invites('a2000000-0000-4000-8000-000000000002')) then
    raise exception 'Unrelated identity can list invitations';
  end if;
  if (public.accept_team_invite()->>'accepted')::boolean is distinct from false then
    raise exception 'Unrelated identity accepted an invitation';
  end if;
end $phase21$;

select set_config('request.jwt.claim.sub','a1000000-0000-4000-8000-000000000006',true);
select set_config('request.jwt.claims','{"sub":"a1000000-0000-4000-8000-000000000006","email":"phase21-rpc-invitee@example.invalid","role":"authenticated"}',true);
do $phase21$
declare result jsonb;
begin
  if (select count(*) from public.list_company_invites('a2000000-0000-4000-8000-000000000002')) <> 1 then
    raise exception 'Invitee cannot see its own invitation';
  end if;
  result := public.accept_team_invite();
  if (result->>'accepted')::boolean is distinct from true or result->>'role' <> 'viewer' then
    raise exception 'Verified invitee could not accept its viewer invitation';
  end if;
  if not public.is_company_member('a2000000-0000-4000-8000-000000000002') or
     public.is_company_member('a2000000-0000-4000-8000-000000000001') or
     public.is_company_admin('a2000000-0000-4000-8000-000000000002') or
     public.can_edit_workspace_inventory('a2000000-0000-4000-8000-000000000002') or
     public.can_edit_decision_actions('a2000000-0000-4000-8000-000000000002') then
    raise exception 'Viewer invitation granted incorrect tenant or write privileges';
  end if;
  if (public.accept_team_invite()->>'accepted')::boolean is distinct from false then
    raise exception 'Previously accepted invitation was accepted again';
  end if;
end $phase21$;

reset role;
select 'PASS: role, tenant and privileged RPC fixture checks' as phase10_result;
rollback;

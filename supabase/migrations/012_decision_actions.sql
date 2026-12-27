-- Separate execution records; do not modify existing estimated initiatives.
-- Apply to staging before enabling authenticated Phase 9 writes.
create unique index if not exists reduction_initiatives_company_id_id_key on public.reduction_initiatives(company_id,id);
create table if not exists public.decision_actions (
 company_id uuid not null references public.companies(id) on delete cascade,
 initiative_id text not null,
 owner_name text not null default '' check(length(owner_name)<=150),
 due_date date,
 progress_pct integer not null default 0 check(progress_pct between 0 and 100),
 notes text not null default '' check(length(notes)<=2000),
 measurement_start date,
 measurement_end date,
 baseline_cost_eur numeric(15,2) check(baseline_cost_eur between 0 and 1000000000000),
 actual_cost_eur numeric(15,2) check(actual_cost_eur between 0 and 1000000000000),
 evidence_ref text check(length(evidence_ref)<=500),
 outcome_reviewed boolean not null default false,
 reviewed_by uuid,
 reviewed_at timestamptz,
 revision integer not null default 1 check(revision>0),
 updated_at timestamptz not null default now(),
 updated_by uuid,
 primary key(company_id,initiative_id),
 foreign key(company_id,initiative_id) references public.reduction_initiatives(company_id,id) on delete cascade,
 constraint complete_decision_outcome check (
  (measurement_start is null and measurement_end is null and baseline_cost_eur is null and actual_cost_eur is null and evidence_ref is null and not outcome_reviewed)
  or (measurement_start is not null and measurement_end is not null and measurement_start<=measurement_end and baseline_cost_eur is not null and actual_cost_eur is not null and evidence_ref is not null and length(trim(evidence_ref))>0)
 )
);
alter table public.decision_actions enable row level security;
create or replace function public.can_edit_decision_actions(p_company_id uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
 select exists(select 1 from public.company_members cm where cm.company_id=p_company_id and cm.user_id=auth.uid() and cm.role in ('admin','manager','member'));
$$;
revoke all on function public.can_edit_decision_actions(uuid) from public;
grant execute on function public.can_edit_decision_actions(uuid) to authenticated;
drop policy if exists decision_actions_read on public.decision_actions;
create policy decision_actions_read on public.decision_actions for select to authenticated using(public.is_company_member(company_id));
drop policy if exists decision_actions_insert on public.decision_actions;
create policy decision_actions_insert on public.decision_actions for insert to authenticated with check(public.can_edit_decision_actions(company_id));
drop policy if exists decision_actions_update on public.decision_actions;
create policy decision_actions_update on public.decision_actions for update to authenticated using(public.can_edit_decision_actions(company_id)) with check(public.can_edit_decision_actions(company_id));
revoke all on public.decision_actions from anon,authenticated;
grant select,insert,update on public.decision_actions to authenticated;

-- Authenticated actor and monotonically increasing revision are set by the database.
-- Measurement changes invalidate review, and only a distinct manager/admin review
-- operation on an unchanged outcome may set the review flag.
create or replace function public.guard_decision_action()
returns trigger language plpgsql security definer set search_path = '' as $$
declare changed boolean;
begin
 if not public.can_edit_decision_actions(new.company_id) then
  raise exception 'Action write not permitted' using errcode='42501';
 end if;
 if new.measurement_end is not null and new.measurement_end > (now() at time zone 'UTC')::date then
  raise exception 'Measurement period cannot end in the future' using errcode='23514';
 end if;
 if TG_OP='INSERT' then
  new.revision:=1;
  new.outcome_reviewed:=false;
  new.reviewed_by:=null;
  new.reviewed_at:=null;
 else
  if new.company_id is distinct from old.company_id or new.initiative_id is distinct from old.initiative_id then
   raise exception 'Initiative identity cannot change' using errcode='23514';
  end if;
  new.revision:=old.revision+1;
  changed := row(new.measurement_start,new.measurement_end,new.baseline_cost_eur,new.actual_cost_eur,new.evidence_ref) is distinct from row(old.measurement_start,old.measurement_end,old.baseline_cost_eur,old.actual_cost_eur,old.evidence_ref);
  if changed or not new.outcome_reviewed then
   new.outcome_reviewed:=false;
   new.reviewed_by:=null;
   new.reviewed_at:=null;
  elsif not old.outcome_reviewed then
   if not exists(select 1 from public.company_members cm where cm.company_id=new.company_id and cm.user_id=auth.uid() and cm.role in ('admin','manager')) or new.measurement_start is null then
    raise exception 'Outcome review requires manager or admin and a recorded outcome' using errcode='42501';
   end if;
   new.reviewed_by:=auth.uid();
   new.reviewed_at:=now();
  else
   new.reviewed_by:=old.reviewed_by;
   new.reviewed_at:=old.reviewed_at;
  end if;
 end if;
 new.updated_at:=now();
 new.updated_by:=auth.uid();
 return new;
end;
$$;
revoke all on function public.guard_decision_action() from public;
drop trigger if exists decision_action_guard on public.decision_actions;
create trigger decision_action_guard before insert or update on public.decision_actions for each row execute function public.guard_decision_action();

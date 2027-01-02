-- Append-only HUMAN document review; not legal or independent third-party assurance.
-- No change to existing evidence metadata, storage objects, inventory, or Auth users.
create table public.evidence_review_events (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  evidence_id uuid not null,
  document_name text not null,
  reviewer_id uuid default auth.uid() references auth.users(id) on delete set null,
  decision text not null check (decision in ('verified','rejected','pending')),
  note text not null check (char_length(btrim(note)) between 3 and 500),
  previous_review_id uuid,
  created_at timestamptz not null default clock_timestamp()
);
comment on table public.evidence_review_events is 'Append-only document review events. Evidence ID and file name are snapshots retained when a document is deleted. Not regulatory attestation.';
create index evidence_review_company_recent_idx on public.evidence_review_events(company_id, created_at desc, id desc);
create index evidence_review_document_recent_idx on public.evidence_review_events(company_id, evidence_id, created_at desc, id desc);
-- Prevent concurrent decisions from forking an event chain.
create unique index evidence_review_initial_once_idx on public.evidence_review_events(company_id,evidence_id) where previous_review_id is null;
create unique index evidence_review_previous_once_idx on public.evidence_review_events(previous_review_id) where previous_review_id is not null;

alter table public.evidence_review_events enable row level security;
revoke all on table public.evidence_review_events from public, anon, authenticated, service_role;
grant select on table public.evidence_review_events to authenticated, service_role;
-- Reviewer, date, event ID and document snapshot are database-controlled.
grant insert(company_id,evidence_id,decision,note,previous_review_id) on table public.evidence_review_events to authenticated;

create policy evidence_review_read on public.evidence_review_events for select to authenticated
using (public.is_company_member(company_id));

create policy evidence_review_append on public.evidence_review_events for insert to authenticated
with check (
  reviewer_id = (select auth.uid())
  and exists (
    select 1 from public.company_members m
    where m.company_id = evidence_review_events.company_id and m.user_id = (select auth.uid())
      and m.role in ('admin','manager')
  )
  and exists (
    select 1 from public.evidence_files f
    where f.id = evidence_review_events.evidence_id and f.company_id = evidence_review_events.company_id
      and f.activity_id is null
      and f.storage_path like (f.company_id::text || '/compliance/%')
      and f.uploaded_by is distinct from (select auth.uid())
  )
);
-- No UPDATE or DELETE grants or policies. FK-driven nullification on user removal
-- retains the historical event; company removal follows existing workspace cascades.

create function public.prepare_evidence_review_event()
returns trigger language plpgsql security invoker set search_path = ''
as $$
declare current_review uuid;
begin
  select f.file_name into new.document_name from public.evidence_files f
  where f.company_id = new.company_id and f.id = new.evidence_id
    and f.activity_id is null and f.storage_path like (f.company_id::text || '/compliance/%')
    and f.uploaded_by is distinct from (select auth.uid());
  if not found then
    raise exception 'Document not eligible for review' using errcode = '42501';
  end if;
  select r.id into current_review from public.evidence_review_events r
  where r.company_id = new.company_id and r.evidence_id = new.evidence_id
  order by r.created_at desc, r.id desc limit 1;
  if current_review is distinct from new.previous_review_id then
    raise exception 'Review version conflict' using errcode = '40001';
  end if;
  new.note := btrim(new.note);
  return new;
end;
$$;
revoke all on function public.prepare_evidence_review_event() from public, anon, authenticated, service_role;
create trigger prepare_evidence_review_event before insert on public.evidence_review_events
for each row execute function public.prepare_evidence_review_event();

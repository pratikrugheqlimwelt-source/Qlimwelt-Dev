-- Staging validation first. Restrictive policies narrow core writes without changing existing select policies.
create or replace function public.can_edit_workspace_inventory(p_company_id uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists(select 1 from public.company_members cm
    where cm.company_id = p_company_id and cm.user_id = auth.uid()
      and cm.role in ('admin','manager','member'));
$$;
revoke all on function public.can_edit_workspace_inventory(uuid) from public;
grant execute on function public.can_edit_workspace_inventory(uuid) to authenticated;

do $$
declare t text;
begin
  foreach t in array array['facilities','vehicles','suppliers','emission_activities','reduction_initiatives','assessments']
  loop
    execute format('drop policy if exists phase10_editor_insert on public.%I',t);
    execute format('create policy phase10_editor_insert on public.%I as restrictive for insert to authenticated with check (public.can_edit_workspace_inventory(company_id))',t);
    execute format('drop policy if exists phase10_editor_update on public.%I',t);
    execute format('create policy phase10_editor_update on public.%I as restrictive for update to authenticated using (public.can_edit_workspace_inventory(company_id)) with check (public.can_edit_workspace_inventory(company_id))',t);
    execute format('drop policy if exists phase10_editor_delete on public.%I',t);
    execute format('create policy phase10_editor_delete on public.%I as restrictive for delete to authenticated using (public.can_edit_workspace_inventory(company_id))',t);
  end loop;
end $$;
drop policy if exists phase10_settings_admin_insert on public.company_settings;
create policy phase10_settings_admin_insert on public.company_settings as restrictive for insert to authenticated with check (public.is_company_admin(company_id));
-- Existing update/delete policies remain in force; this does not grant any new access.

-- Consolidate equivalent invitation SELECT permissions and evaluate JWT identity once per query.
ALTER POLICY team_invites_select ON public.team_invites TO authenticated USING (
  public.is_company_member(company_id) OR
  ((SELECT auth.uid()) IS NOT NULL AND lower(email)=lower(NULLIF((SELECT auth.jwt()->>'email'),'')))
);
DROP POLICY team_invites_select_own_email ON public.team_invites;

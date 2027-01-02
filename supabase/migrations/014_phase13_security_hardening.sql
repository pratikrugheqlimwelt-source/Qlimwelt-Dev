-- Phase 13 least-privilege and RLS initplan hardening.
-- This migration changes only function grants, search_path and policies, not business records.
ALTER FUNCTION public.set_updated_at() SET search_path TO pg_catalog;
REVOKE EXECUTE ON FUNCTION public.accept_team_invite(), public.complete_onboarding(jsonb), public.can_edit_decision_actions(uuid), public.can_edit_workspace_inventory(uuid), public.is_company_admin(uuid), public.is_company_member(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.accept_team_invite(), public.complete_onboarding(jsonb), public.can_edit_decision_actions(uuid), public.can_edit_workspace_inventory(uuid), public.is_company_admin(uuid), public.is_company_member(uuid) TO authenticated, service_role;
REVOKE EXECUTE ON FUNCTION public.guard_decision_action(), public.handle_new_user(), public.set_updated_at() FROM PUBLIC, anon, authenticated;

ALTER POLICY company_api_keys_select ON public.company_api_keys TO authenticated USING (public.is_company_admin(company_id));
ALTER POLICY company_api_keys_insert ON public.company_api_keys TO authenticated WITH CHECK (public.is_company_admin(company_id));
ALTER POLICY company_api_keys_update ON public.company_api_keys TO authenticated USING (public.is_company_admin(company_id)) WITH CHECK (public.is_company_admin(company_id));

ALTER POLICY evidence_insert ON public.evidence_files TO authenticated WITH CHECK (
  public.can_edit_workspace_inventory(company_id) AND uploaded_by=(SELECT auth.uid())
  AND (activity_id IS NULL OR EXISTS (SELECT 1 FROM public.emission_activities a WHERE a.id=evidence_files.activity_id AND a.company_id=evidence_files.company_id))
);
ALTER POLICY evidence_delete ON public.evidence_files TO authenticated USING (
  public.is_company_admin(company_id) OR (public.can_edit_workspace_inventory(company_id) AND uploaded_by=(SELECT auth.uid()))
);
ALTER POLICY onboarding_insert_own ON public.onboarding_responses TO authenticated WITH CHECK ((SELECT auth.uid())=user_id AND public.is_company_member(company_id));

-- Only actual UUID folder prefixes may reach membership functions.
ALTER POLICY evidence_storage_select ON storage.objects TO authenticated USING (
  bucket_id='evidence' AND CASE WHEN (storage.foldername(name))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN public.is_company_member(((storage.foldername(name))[1])::uuid) ELSE false END
);
ALTER POLICY evidence_storage_insert ON storage.objects TO authenticated WITH CHECK (
  bucket_id='evidence' AND CASE WHEN (storage.foldername(name))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN public.can_edit_workspace_inventory(((storage.foldername(name))[1])::uuid) ELSE false END
);
ALTER POLICY evidence_storage_delete ON storage.objects TO authenticated USING (
  bucket_id='evidence' AND CASE WHEN (storage.foldername(name))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN (public.is_company_admin(((storage.foldername(name))[1])::uuid) OR (public.can_edit_workspace_inventory(((storage.foldername(name))[1])::uuid) AND owner_id=(SELECT auth.uid())::text)) ELSE false END
);

-- Scope tenant-membership checks to authenticated users; keep every predicate and policy type intact.
DO $$ DECLARE p record; BEGIN
  FOR p IN SELECT schemaname,tablename,policyname FROM pg_policies WHERE schemaname IN ('public','storage') AND roles=ARRAY['public']::name[] AND (coalesce(qual,'')||' '||coalesce(with_check,'')) ~ '(is_company_(member|admin)|can_edit_(workspace_inventory|decision_actions))[(]' LOOP
    EXECUTE format('ALTER POLICY %I ON %I.%I TO authenticated',p.policyname,p.schemaname,p.tablename);
  END LOOP;
END $$;

-- Evaluate per-request identity once instead of repeating it for each row; preserve existing role and Boolean logic.
DO $$ DECLARE p record; q text; c text; ddl text; BEGIN
  FOR p IN SELECT schemaname,tablename,policyname,qual,with_check FROM pg_policies WHERE schemaname='public' AND tablename IN ('evidence_files','assessments','profiles','onboarding_responses','notifications','team_invites') AND (coalesce(qual,'')||' '||coalesce(with_check,'')) ~ 'auth[.]uid[(][)]' LOOP
    q:=p.qual; c:=p.with_check;
    IF q IS NOT NULL AND q !~* 'select[[:space:]]+auth[.]uid' THEN q:=regexp_replace(q,'auth[.]uid[(][)]','(select auth.uid())','g'); END IF;
    IF c IS NOT NULL AND c !~* 'select[[:space:]]+auth[.]uid' THEN c:=regexp_replace(c,'auth[.]uid[(][)]','(select auth.uid())','g'); END IF;
    IF q IS DISTINCT FROM p.qual OR c IS DISTINCT FROM p.with_check THEN
      ddl:=format('ALTER POLICY %I ON %I.%I',p.policyname,p.schemaname,p.tablename);
      IF q IS NOT NULL THEN ddl:=ddl||' USING ('||q||')'; END IF;
      IF c IS NOT NULL THEN ddl:=ddl||' WITH CHECK ('||c||')'; END IF;
      EXECUTE ddl;
    END IF;
  END LOOP;
END $$;

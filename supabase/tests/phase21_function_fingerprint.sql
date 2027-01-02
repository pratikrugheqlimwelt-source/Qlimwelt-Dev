-- Read-only per-function metadata for diagnosing a function fingerprint mismatch.
-- Never output source bodies from a hosted database in public logs.
SELECT p.proname, pg_get_function_identity_arguments(p.oid) AS arguments,
  md5(p.prosrc) AS body_hash,
  md5(regexp_replace(p.prosrc, '[[:space:]]+', ' ', 'g')) AS whitespace_folded_body_hash,
  md5(pg_get_functiondef(p.oid)) AS definition_hash,
  md5(jsonb_build_array(p.prosecdef,p.provolatile,p.proparallel,p.proisstrict,p.proleakproof,p.proconfig)::text) AS attributes_hash,
  has_function_privilege('anon',p.oid,'EXECUTE') AS anon_execute,
  has_function_privilege('authenticated',p.oid,'EXECUTE') AS authenticated_execute
FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
WHERE n.nspname='public' AND p.prokind IN ('f','p')
ORDER BY p.proname, arguments;

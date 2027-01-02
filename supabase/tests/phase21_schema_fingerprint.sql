-- Read only. Output contains counts and fingerprints, no customer records or secrets.
-- Compare on the same database major version; mismatches require manual review, never automatic repair.
WITH app_tables AS (
  SELECT c.oid, n.nspname, c.relname, c.relrowsecurity, c.relforcerowsecurity
  FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
  WHERE n.nspname='public' AND c.relkind IN ('r','p')
), app_functions AS (
  SELECT p.*, n.nspname, pg_get_function_identity_arguments(p.oid) args
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.prokind IN ('f','p')
), metadata AS (
  SELECT 'tables_and_rls' AS category, jsonb_build_array(relname,relrowsecurity,relforcerowsecurity)::text AS item FROM app_tables
  UNION ALL SELECT 'columns', jsonb_build_array(t.relname,a.attnum,a.attname,format_type(a.atttypid,a.atttypmod),a.attnotnull,a.attidentity,a.attgenerated,pg_get_expr(d.adbin,d.adrelid))::text
  FROM app_tables t JOIN pg_attribute a ON a.attrelid=t.oid AND a.attnum>0 AND NOT a.attisdropped LEFT JOIN pg_attrdef d ON d.adrelid=t.oid AND d.adnum=a.attnum
  UNION ALL SELECT 'constraints',jsonb_build_array(t.relname,c.conname,pg_get_constraintdef(c.oid),c.convalidated)::text FROM app_tables t JOIN pg_constraint c ON c.conrelid=t.oid
  UNION ALL SELECT 'indexes',jsonb_build_array(t.relname,pg_get_indexdef(i.indexrelid),i.indisvalid)::text FROM app_tables t JOIN pg_index i ON i.indrelid=t.oid
  UNION ALL SELECT 'policies',jsonb_build_array(schemaname,tablename,policyname,permissive,roles,cmd,qual,with_check)::text FROM pg_policies WHERE schemaname='public' OR (schemaname='storage' AND tablename='objects' AND policyname LIKE 'evidence_storage_%')
  UNION ALL SELECT 'functions',jsonb_build_array(proname,args,pg_get_functiondef(oid),prosecdef,has_function_privilege('anon',oid,'EXECUTE'),has_function_privilege('authenticated',oid,'EXECUTE'))::text FROM app_functions
  UNION ALL SELECT 'triggers',jsonb_build_array(n.nspname,c.relname,g.tgname,g.tgenabled,pg_get_triggerdef(g.oid))::text FROM pg_trigger g JOIN pg_class c ON c.oid=g.tgrelid JOIN pg_namespace n ON n.oid=c.relnamespace WHERE NOT g.tgisinternal AND (n.nspname='public' OR (n.nspname='auth' AND c.relname='users' AND g.tgname='on_auth_user_created'))
  UNION ALL SELECT 'table_grants',jsonb_build_array(t.relname,r.role,p.privilege,has_table_privilege(r.role,t.oid,p.privilege))::text FROM app_tables t CROSS JOIN (VALUES ('anon'),('authenticated'),('service_role')) r(role) CROSS JOIN (VALUES ('SELECT'),('INSERT'),('UPDATE'),('DELETE'),('TRUNCATE'),('REFERENCES'),('TRIGGER')) p(privilege)
  UNION ALL SELECT 'review_column_grants',jsonb_build_array(t.relname,a.attname,r.role,p.privilege,has_column_privilege(r.role,t.oid,a.attname,p.privilege))::text FROM app_tables t JOIN pg_attribute a ON a.attrelid=t.oid AND a.attnum>0 AND NOT a.attisdropped CROSS JOIN (VALUES ('anon'),('authenticated'),('service_role')) r(role) CROSS JOIN (VALUES ('SELECT'),('INSERT'),('UPDATE'),('REFERENCES')) p(privilege) WHERE t.relname='evidence_review_events'
)
SELECT category,count(*) AS objects,md5(string_agg(item,E'\n' ORDER BY item COLLATE "C")) AS fingerprint FROM metadata GROUP BY category
UNION ALL SELECT 'postgres_major',1,split_part(current_setting('server_version'),'.',1)
ORDER BY category;

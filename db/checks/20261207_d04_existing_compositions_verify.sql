-- 全部只读；结构结果应与原D04迁移及Repository逐项对照。
SELECT column_name,data_type,udt_name,is_nullable,column_default
FROM information_schema.columns WHERE table_schema='public' AND table_name='cs_compositions'
ORDER BY ordinal_position;
SELECT conname,contype,pg_get_constraintdef(oid) AS definition
FROM pg_constraint WHERE conrelid=to_regclass('public.cs_compositions');
SELECT indexname,indexdef FROM pg_indexes WHERE schemaname='public' AND tablename='cs_compositions';
SELECT relrowsecurity,relforcerowsecurity FROM pg_class WHERE oid=to_regclass('public.cs_compositions');
SELECT policyname,permissive,roles,cmd,qual,with_check FROM pg_policies
WHERE schemaname='public' AND tablename='cs_compositions';
SELECT r.rolname,r.rolbypassrls,
 has_table_privilege(r.oid,c.oid,'SELECT') AS can_select,
 has_table_privilege(r.oid,c.oid,'INSERT') AS can_insert,
 has_table_privilege(r.oid,c.oid,'UPDATE') AS can_update,
 has_table_privilege(r.oid,c.oid,'DELETE') AS can_delete,
 has_table_privilege(r.oid,c.oid,'TRUNCATE') AS can_truncate,
 has_table_privilege(r.oid,c.oid,'REFERENCES') AS can_reference,
 has_table_privilege(r.oid,c.oid,'TRIGGER') AS can_trigger
FROM pg_roles r CROSS JOIN pg_class c
WHERE c.oid=to_regclass('public.cs_compositions') AND r.rolname IN ('anon','authenticated','service_role');
SELECT grantee,column_name,privilege_type FROM information_schema.column_privileges
WHERE table_schema='public' AND table_name='cs_compositions'
 AND grantee IN ('PUBLIC','anon','authenticated');

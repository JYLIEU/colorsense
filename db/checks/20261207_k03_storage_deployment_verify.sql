-- 部署后只读复查；不是上传/写权限或真实跨用户测试的替代品。
-- 复用其他Bucket时，将下行ID改为选定ID。
SELECT id,name,public,file_size_limit,allowed_mime_types
FROM storage.buckets WHERE id='colorsense-private';
SELECT schemaname,tablename,policyname,permissive,roles,cmd,qual,with_check
FROM pg_policies
WHERE schemaname='storage' AND policyname IN ('cs_d_k03_private_objects_guard','cs_d_k03_private_buckets_guard');
SELECT n.nspname,c.relname,c.relrowsecurity,c.relforcerowsecurity,pg_get_userbyid(c.relowner) AS owner
FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
WHERE (n.nspname='storage' AND c.relname IN ('buckets','objects'))
   OR (n.nspname='public' AND c.relname IN ('cs_resources','cs_compositions'));
SELECT c.relname,r.rolname,r.rolbypassrls,
       has_table_privilege(r.oid,c.oid,'SELECT') AS can_select,
       has_table_privilege(r.oid,c.oid,'INSERT') AS can_insert,
       has_table_privilege(r.oid,c.oid,'UPDATE') AS can_update,
       has_table_privilege(r.oid,c.oid,'DELETE') AS can_delete,
       has_table_privilege(r.oid,c.oid,'TRUNCATE') AS can_truncate,
       has_table_privilege(r.oid,c.oid,'REFERENCES') AS can_reference,
       has_table_privilege(r.oid,c.oid,'TRIGGER') AS can_trigger
FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
CROSS JOIN pg_roles r
WHERE n.nspname='public' AND c.relname IN ('cs_resources','cs_compositions')
  AND r.rolname IN ('anon','authenticated','service_role');
SELECT table_name,column_name,data_type,is_nullable,column_default
FROM information_schema.columns WHERE table_schema='public' AND table_name IN ('cs_resources','cs_compositions')
ORDER BY table_name,ordinal_position;
SELECT tablename,indexname,indexdef FROM pg_indexes
WHERE schemaname='public' AND tablename IN ('cs_resources','cs_compositions');

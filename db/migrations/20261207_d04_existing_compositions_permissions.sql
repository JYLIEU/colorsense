-- 仅修复现有D表ACL，不建表、不改字段/索引/全局默认权限。可重复执行。
-- 先核对完整结构：20261206_d041_compositions_readonly_preflight.sql第4-10项。
-- 本文件不证明结构兼容；实际REST执行角色须另行确认为service_role。
BEGIN;
DO $guard$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_class WHERE oid=to_regclass('public.cs_compositions') AND relkind='r' AND relrowsecurity) THEN
    RAISE EXCEPTION 'Expected existing ordinary table with RLS enabled';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='service_role' AND rolbypassrls AND NOT rolsuper) THEN
    RAISE EXCEPTION 'Expected service_role attributes not confirmed';
  END IF;
  IF NOT has_schema_privilege('service_role','public','USAGE') THEN
    RAISE EXCEPTION 'Existing schema access missing; stop without changing shared grants';
  END IF;
  IF EXISTS (
    SELECT 1 FROM pg_roles r CROSS JOIN pg_class c
    WHERE c.oid='public.cs_compositions'::regclass
      AND r.rolname IN ('anon','authenticated','service_role')
      AND (r.rolsuper OR pg_has_role(r.oid,c.relowner,'MEMBER'))
  ) THEN
    RAISE EXCEPTION 'Application role owns table or can reach owner role; stop without changing ownership/memberships';
  END IF;
END;
$guard$;
REVOKE ALL ON TABLE public.cs_compositions FROM PUBLIC,anon,authenticated,service_role;
-- 表级REVOKE不会清除独立列级ACL。列名来自系统目录，逐个用%I引用。
-- RESTRICT遇到依赖授权时直接报错，禁止CASCADE扩散到其他角色。
DO $columns$
DECLARE
  columns_sql text;
BEGIN
  SELECT string_agg(format('%I',attname),',' ORDER BY attnum) INTO columns_sql
  FROM pg_attribute WHERE attrelid='public.cs_compositions'::regclass
    AND attnum>0 AND NOT attisdropped;
  IF columns_sql IS NULL THEN RAISE EXCEPTION 'No application columns found'; END IF;
  EXECUTE format('REVOKE SELECT (%s) ON TABLE public.cs_compositions FROM anon RESTRICT',columns_sql);
  EXECUTE format('REVOKE INSERT (%1$s), REFERENCES (%1$s), SELECT (%1$s), UPDATE (%1$s) ON TABLE public.cs_compositions FROM authenticated RESTRICT',columns_sql);
  EXECUTE format('REVOKE ALL PRIVILEGES (%s) ON TABLE public.cs_compositions FROM PUBLIC,anon,service_role RESTRICT',columns_sql);
END;
$columns$;
GRANT SELECT,INSERT,UPDATE ON TABLE public.cs_compositions TO service_role;
-- service_role绕过RLS，D服务端查询必须继续带已验证user_id；删除为UPDATE软删除。
DO $verify$
BEGIN
  IF (has_table_privilege('anon','public.cs_compositions','SELECT')
      OR has_table_privilege('anon','public.cs_compositions','INSERT')
      OR has_table_privilege('anon','public.cs_compositions','UPDATE')
      OR has_table_privilege('anon','public.cs_compositions','DELETE')
      OR has_table_privilege('anon','public.cs_compositions','TRUNCATE')
      OR has_table_privilege('anon','public.cs_compositions','REFERENCES')
      OR has_table_privilege('anon','public.cs_compositions','TRIGGER'))
     OR (has_table_privilege('authenticated','public.cs_compositions','SELECT')
         OR has_table_privilege('authenticated','public.cs_compositions','INSERT')
         OR has_table_privilege('authenticated','public.cs_compositions','UPDATE')
         OR has_table_privilege('authenticated','public.cs_compositions','DELETE')
         OR has_table_privilege('authenticated','public.cs_compositions','TRUNCATE')
         OR has_table_privilege('authenticated','public.cs_compositions','REFERENCES')
         OR has_table_privilege('authenticated','public.cs_compositions','TRIGGER'))
     OR (has_table_privilege('service_role','public.cs_compositions','DELETE')
         OR has_table_privilege('service_role','public.cs_compositions','TRUNCATE')
         OR has_table_privilege('service_role','public.cs_compositions','REFERENCES')
         OR has_table_privilege('service_role','public.cs_compositions','TRIGGER')) THEN
    RAISE EXCEPTION 'Effective privileges still excessive; transaction aborted, inspect inheritance/column grants';
  END IF;
  -- pg_attribute.attacl才是独立列级授权，information_schema视图可能混合表级权限。
  IF EXISTS (SELECT 1 FROM pg_attribute a
             CROSS JOIN LATERAL aclexplode(a.attacl) acl
             WHERE a.attrelid='public.cs_compositions'::regclass AND a.attnum>0 AND NOT a.attisdropped
               AND (acl.grantee=0 OR acl.grantee IN
                    (SELECT oid FROM pg_roles WHERE rolname IN ('anon','authenticated','service_role')))) THEN
    RAISE EXCEPTION 'Direct column ACL remains; transaction aborted';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles r CROSS JOIN pg_attribute a
             WHERE r.rolname IN ('anon','authenticated')
               AND a.attrelid='public.cs_compositions'::regclass AND a.attnum>0 AND NOT a.attisdropped
               AND (has_column_privilege(r.oid,a.attrelid,a.attnum,'SELECT')
                    OR has_column_privilege(r.oid,a.attrelid,a.attnum,'INSERT')
                    OR has_column_privilege(r.oid,a.attrelid,a.attnum,'UPDATE')
                    OR has_column_privilege(r.oid,a.attrelid,a.attnum,'REFERENCES')))
     OR EXISTS (SELECT 1 FROM pg_attribute a
                WHERE a.attrelid='public.cs_compositions'::regclass AND a.attnum>0 AND NOT a.attisdropped
                  AND has_column_privilege('service_role',a.attrelid,a.attnum,'REFERENCES')) THEN
    RAISE EXCEPTION 'Effective column privileges remain excessive; inspect ACL sources and inherited roles';
  END IF;
  IF NOT (has_table_privilege('service_role','public.cs_compositions','SELECT')
          AND has_table_privilege('service_role','public.cs_compositions','INSERT')
          AND has_table_privilege('service_role','public.cs_compositions','UPDATE')) THEN
    RAISE EXCEPTION 'Required service_role privileges missing';
  END IF;
  -- MEMBER同时保守检查可达角色；即使当前不自动继承，也不假定其不能切换角色。
  IF EXISTS (SELECT 1 FROM pg_roles base JOIN pg_roles parent ON pg_has_role(base.oid,parent.oid,'MEMBER')
             WHERE base.rolname IN ('anon','authenticated','service_role') AND parent.oid<>base.oid
               AND (parent.rolsuper OR
                    (has_table_privilege(parent.oid,'public.cs_compositions','DELETE')
                     OR has_table_privilege(parent.oid,'public.cs_compositions','TRUNCATE')
                     OR has_table_privilege(parent.oid,'public.cs_compositions','REFERENCES')
                     OR has_table_privilege(parent.oid,'public.cs_compositions','TRIGGER')) OR
                    (base.rolname IN ('anon','authenticated') AND
                     (has_table_privilege(parent.oid,'public.cs_compositions','SELECT')
                      OR has_table_privilege(parent.oid,'public.cs_compositions','INSERT')
                      OR has_table_privilege(parent.oid,'public.cs_compositions','UPDATE'))) OR
                    EXISTS (SELECT 1 FROM pg_attribute a
                            WHERE a.attrelid='public.cs_compositions'::regclass AND a.attnum>0 AND NOT a.attisdropped
                              AND (has_column_privilege(parent.oid,a.attrelid,a.attnum,'REFERENCES')
                               OR (base.rolname IN ('anon','authenticated') AND
                                   (has_column_privilege(parent.oid,a.attrelid,a.attnum,'SELECT')
                                    OR has_column_privilege(parent.oid,a.attrelid,a.attnum,'INSERT')
                                    OR has_column_privilege(parent.oid,a.attrelid,a.attnum,'UPDATE'))))))) THEN
    RAISE EXCEPTION 'Reachable shared role retains excessive rights; stop without modifying shared roles';
  END IF;
  IF current_setting('server_version_num')::integer>=170000 THEN
    IF has_table_privilege('anon','public.cs_compositions','MAINTAIN')
       OR has_table_privilege('authenticated','public.cs_compositions','MAINTAIN')
       OR has_table_privilege('service_role','public.cs_compositions','MAINTAIN')
       OR EXISTS (SELECT 1 FROM pg_roles base JOIN pg_roles parent ON pg_has_role(base.oid,parent.oid,'MEMBER')
                  WHERE base.rolname IN ('anon','authenticated','service_role')
                    AND has_table_privilege(parent.oid,'public.cs_compositions','MAINTAIN')) THEN
      RAISE EXCEPTION 'Unexpected effective MAINTAIN privileges';
    END IF;
  END IF;
END;
$verify$;
COMMIT;

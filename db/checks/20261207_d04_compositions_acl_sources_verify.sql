-- 仅SELECT，可在权限修复前后执行；不返回用户数据或凭据。
-- SQL编辑器角色不证明实际PostgREST身份。
SELECT current_user AS sql_editor_role,current_setting('server_version_num') AS pg_version;
SELECT c.relname,pg_get_userbyid(c.relowner) AS table_owner,c.relrowsecurity,c.relforcerowsecurity,
       c.relacl
FROM pg_class c WHERE c.oid=to_regclass('public.cs_compositions');

-- 实际表级ACL的授权者和接收者；不把默认ACL误认为当前有效授权。
SELECT pg_get_userbyid(x.grantor) AS grantor,
       CASE WHEN x.grantee=0 THEN 'PUBLIC' ELSE pg_get_userbyid(x.grantee) END AS grantee,
       x.privilege_type,x.is_grantable
FROM pg_class c CROSS JOIN LATERAL aclexplode(COALESCE(c.relacl,acldefault('r',c.relowner))) x
WHERE c.oid=to_regclass('public.cs_compositions');
-- 真正独立列级ACL；预期修复后PUBLIC及三个应用角色无直接列级ACL。
SELECT a.attname,pg_get_userbyid(x.grantor) AS grantor,
       CASE WHEN x.grantee=0 THEN 'PUBLIC' ELSE pg_get_userbyid(x.grantee) END AS grantee,
       x.privilege_type,x.is_grantable
FROM pg_attribute a CROSS JOIN LATERAL aclexplode(a.attacl) x
WHERE a.attrelid=to_regclass('public.cs_compositions') AND a.attnum>0 AND NOT a.attisdropped;

-- 直接角色成员关系，及所有间接可达角色；只检查，不REVOKE共享成员关系。
SELECT member.rolname AS member_role,parent.rolname AS parent_role,m.admin_option
FROM pg_auth_members m JOIN pg_roles member ON member.oid=m.member JOIN pg_roles parent ON parent.oid=m.roleid;
SELECT base.rolname AS application_role,parent.rolname AS reachable_role,
       pg_has_role(base.oid,parent.oid,'USAGE') AS privileges_available_now,
       parent.rolsuper,parent.rolbypassrls,parent.rolinherit,
       parent.oid=c.relowner AS is_table_owner,
       has_table_privilege(parent.oid,c.oid,'DELETE,TRUNCATE,REFERENCES,TRIGGER') AS has_excess_table_rights
FROM pg_roles base JOIN pg_roles parent ON pg_has_role(base.oid,parent.oid,'MEMBER')
CROSS JOIN pg_class c WHERE base.rolname IN ('anon','authenticated','service_role')
 AND c.oid=to_regclass('public.cs_compositions');

-- 有效权限含PUBLIC、继承、所有权，不仅是直接ACL。service_role仅前三项true。
SELECT r.rolname,r.rolsuper,r.rolbypassrls,p.privilege,
       has_table_privilege(r.oid,c.oid,p.privilege) AS allowed
FROM pg_roles r CROSS JOIN pg_class c
CROSS JOIN (VALUES ('SELECT'),('INSERT'),('UPDATE'),('DELETE'),('TRUNCATE'),('REFERENCES'),('TRIGGER')) p(privilege)
WHERE r.rolname IN ('anon','authenticated','service_role') AND c.oid=to_regclass('public.cs_compositions');
SELECT r.rolname,a.attname,p.privilege,
       has_column_privilege(r.oid,a.attrelid,a.attnum,p.privilege) AS allowed
FROM pg_roles r CROSS JOIN pg_attribute a
CROSS JOIN (VALUES ('SELECT'),('INSERT'),('UPDATE'),('REFERENCES')) p(privilege)
WHERE r.rolname IN ('anon','authenticated','service_role')
 AND a.attrelid=to_regclass('public.cs_compositions') AND a.attnum>0 AND NOT a.attisdropped;
-- PG17+额外检查MAINTAIN；旧版本不会调用不支持的权限名。
SELECT r.rolname,CASE WHEN current_setting('server_version_num')::integer>=170000
 THEN has_table_privilege(r.oid,c.oid,'MAINTAIN') ELSE NULL END AS can_maintain
FROM pg_roles r CROSS JOIN pg_class c
WHERE r.rolname IN ('anon','authenticated','service_role') AND c.oid=to_regclass('public.cs_compositions');

-- 完整约束：检查主键id、唯一(user_id,client_request_id)、所有CHECK、验证状态和可延迟性。
-- 预期CHECK: length(user_id)>0; name长度1..80; snapshot为object;
-- canvas_schema_version=1; revision>0; status属于active/deleted。
SELECT conname,contype,convalidated,condeferrable,condeferred,pg_get_constraintdef(oid,false) AS definition
FROM pg_constraint WHERE conrelid=to_regclass('public.cs_compositions') ORDER BY contype,conname;
SELECT a.attnum,a.attname,format_type(a.atttypid,a.atttypmod) AS type,a.attnotnull,
       pg_get_expr(d.adbin,d.adrelid) AS default_expression
FROM pg_attribute a LEFT JOIN pg_attrdef d ON d.adrelid=a.attrelid AND d.adnum=a.attnum
WHERE a.attrelid=to_regclass('public.cs_compositions') AND a.attnum>0 AND NOT a.attisdropped ORDER BY a.attnum;
SELECT indexname,indexdef FROM pg_indexes WHERE schemaname='public' AND tablename='cs_compositions';
SELECT policyname,permissive,roles,cmd,qual,with_check FROM pg_policies
WHERE schemaname='public' AND tablename='cs_compositions';

-- D04 final acceptance v1: execute this WHOLE file once in the target test database.
-- One statement, one result set; system catalogs only, no business rows or secrets.
-- Preserve every output row including REVIEW. SQL-editor identity is NOT REST identity.
-- REVIEW requires one recorded human decision, not repeated execution until PASS.
WITH
target AS (
  SELECT c.*, n.nspname FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
  WHERE n.nspname='public' AND c.relname='cs_compositions'
),
ctx AS (
  SELECT current_database() AS database_name, statement_timestamp() AS checked_at,
         current_user AS editor_role, current_setting('server_version_num')::integer AS version,
         (SELECT oid FROM target) AS object_oid
),
roles AS (
  SELECT names.name, r.oid, r.rolsuper, r.rolbypassrls, r.rolinherit
  FROM (VALUES ('anon'),('authenticated'),('service_role')) names(name)
  LEFT JOIN pg_roles r ON r.rolname=names.name
),
expected_columns(name,type_name,not_null,default_expression) AS (
  VALUES ('id','uuid',true,NULL::text), ('user_id','text',true,NULL),
    ('client_request_id','uuid',true,NULL), ('name','text',true,NULL),
    ('snapshot','jsonb',true,NULL), ('cover_resource_id','text',false,NULL),
    ('canvas_schema_version','integer',true,NULL), ('revision','integer',true,'1'),
    ('status','text',true,'''active''::text'),
    ('created_at','timestamp with time zone',true,'now()'),
    ('updated_at','timestamp with time zone',true,'now()')
),
cols AS (
  SELECT a.attname::text AS name, a.attnum, format_type(a.atttypid,a.atttypmod) AS type_name,
         a.attnotnull AS not_null, pg_get_expr(d.adbin,d.adrelid) AS default_expression, a.attacl
  FROM pg_attribute a LEFT JOIN pg_attrdef d ON d.adrelid=a.attrelid AND d.adnum=a.attnum
  WHERE a.attrelid=(SELECT object_oid FROM ctx) AND a.attnum>0 AND NOT a.attisdropped
),
cons AS (
  SELECT c.conname,c.contype,c.convalidated,c.condeferrable,c.condeferred,
         pg_get_constraintdef(c.oid,false) AS definition,
         ARRAY(SELECT a.attname::text FROM unnest(c.conkey) WITH ORDINALITY k(num,pos)
               JOIN pg_attribute a ON a.attrelid=c.conrelid AND a.attnum=k.num ORDER BY k.pos) AS columns
  FROM pg_constraint c WHERE c.conrelid=(SELECT object_oid FROM ctx)
),
idx AS (
  SELECT ci.relname, i.indisvalid,i.indisready,i.indisunique,i.indisprimary,
         pg_get_indexdef(i.indexrelid) AS definition,
         pg_get_expr(i.indpred,i.indrelid) AS predicate
  FROM pg_index i JOIN pg_class ci ON ci.oid=i.indexrelid
  WHERE i.indrelid=(SELECT object_oid FROM ctx)
),
policies AS (
  SELECT policyname,permissive,roles,cmd,qual,with_check FROM pg_policies
  WHERE schemaname='public' AND tablename='cs_compositions'
),
table_acl AS (
  SELECT x.grantee,pg_get_userbyid(x.grantor) AS grantor,
         CASE WHEN x.grantee=0 THEN 'PUBLIC' ELSE pg_get_userbyid(x.grantee) END AS grantee_name,
         x.privilege_type,x.is_grantable
  FROM target t CROSS JOIN LATERAL aclexplode(COALESCE(t.relacl,acldefault('r',t.relowner))) x
),
column_acl AS (
  SELECT c.name,x.grantee,pg_get_userbyid(x.grantor) AS grantor,
         CASE WHEN x.grantee=0 THEN 'PUBLIC' ELSE pg_get_userbyid(x.grantee) END AS grantee_name,
         x.privilege_type,x.is_grantable
  FROM cols c CROSS JOIN LATERAL aclexplode(c.attacl) x
),
effective AS (
  SELECT r.name,r.oid,p.privilege,
         CASE WHEN r.oid IS NOT NULL AND c.object_oid IS NOT NULL
           THEN has_table_privilege(r.oid,c.object_oid,p.privilege) END AS allowed,
         (r.name='service_role' AND p.privilege IN ('SELECT','INSERT','UPDATE')) AS expected
  FROM roles r CROSS JOIN ctx c
  CROSS JOIN (VALUES ('SELECT'),('INSERT'),('UPDATE'),('DELETE'),('TRUNCATE'),('REFERENCES'),('TRIGGER')) p(privilege)
),
column_effective AS (
  SELECT r.name,c.name AS column_name,p.privilege,
         has_column_privilege(r.oid,x.object_oid,c.attnum,p.privilege) AS allowed,
         (r.name='service_role' AND p.privilege IN ('SELECT','INSERT','UPDATE')) AS expected
  FROM roles r CROSS JOIN cols c CROSS JOIN ctx x
  CROSS JOIN (VALUES ('SELECT'),('INSERT'),('UPDATE'),('REFERENCES')) p(privilege)
),
reachable AS (
  SELECT r.name AS application_role, parent.rolname AS reachable_role,
         parent.rolsuper,parent.rolbypassrls,parent.rolinherit,
         pg_has_role(r.oid,parent.oid,'USAGE') AS privileges_available_now,
         parent.oid=t.relowner AS is_table_owner,
         has_table_privilege(parent.oid,t.oid,'DELETE') AS can_delete,
         has_table_privilege(parent.oid,t.oid,'DELETE,TRUNCATE,REFERENCES,TRIGGER') AS excess_table,
         has_table_privilege(parent.oid,t.oid,'SELECT,INSERT,UPDATE') AS any_repository_privilege,
         has_any_column_privilege(parent.oid,t.oid,
           CASE WHEN r.name='service_role' THEN 'REFERENCES' ELSE 'SELECT,INSERT,UPDATE,REFERENCES' END) AS excess_column,
         CASE WHEN (SELECT version FROM ctx)>=170000
           THEN has_table_privilege(parent.oid,t.oid,'MAINTAIN') ELSE false END AS can_maintain
  FROM roles r JOIN pg_roles parent ON pg_has_role(r.oid,parent.oid,'MEMBER') CROSS JOIN target t
),
results(check_name,actual,expected,status,explanation) AS (
  SELECT '00.execution_context',to_jsonb(c)::text,'Confirm intended CloudBase test environment','REVIEW',
    'Same statement snapshot and object OID for every check; editor role does not identify REST role.' FROM ctx c
  UNION ALL SELECT '01.table',COALESCE((SELECT jsonb_build_object('oid',oid,'schema',nspname,'name',relname,'kind',relkind)::text FROM target),'null'),
    'public.cs_compositions ordinary table',CASE WHEN EXISTS(SELECT 1 FROM target WHERE relkind='r') THEN 'PASS' ELSE 'FAIL' END,'No table data read.'
  UNION ALL SELECT '02.owner',COALESCE((SELECT pg_get_userbyid(relowner) FROM target),'missing'),
    'Verified maintenance owner; no application role can reach owner',
    CASE WHEN NOT EXISTS(SELECT 1 FROM target) OR EXISTS(SELECT 1 FROM reachable WHERE is_table_owner) THEN 'FAIL' ELSE 'REVIEW' END,
    'Catalog proves current owner, not historical migration creator; record owner approval once.'
  UNION ALL SELECT '03.rls',COALESCE((SELECT jsonb_build_object('enabled',relrowsecurity,'forced',relforcerowsecurity)::text FROM target),'null'),
    'enabled=true; migration leaves forced=false',
    CASE WHEN NOT EXISTS(SELECT 1 FROM target WHERE relrowsecurity) THEN 'FAIL'
         WHEN EXISTS(SELECT 1 FROM target WHERE relforcerowsecurity) THEN 'REVIEW' ELSE 'PASS' END,
    'FORCE does not constrain BYPASSRLS; never replace server owner filtering with RLS.'
  UNION ALL SELECT '04.column.'||COALESCE(e.name,c.name),
    jsonb_build_object('name',c.name,'type',c.type_name,'notNull',c.not_null,'default',c.default_expression)::text,
    jsonb_build_object('type',e.type_name,'notNull',e.not_null,'default',e.default_expression)::text,
    CASE WHEN c.name IS NULL OR e.name IS NULL OR c.type_name<>e.type_name OR c.not_null<>e.not_null THEN 'FAIL'
         WHEN c.default_expression IS NOT DISTINCT FROM e.default_expression THEN 'PASS' ELSE 'REVIEW' END,
    'Default spelling differences need semantic review; UUIDs and timestamps are also written by application.'
    FROM expected_columns e FULL JOIN cols c ON c.name=e.name
  UNION ALL SELECT '05.constraints',COALESCE((SELECT jsonb_agg(to_jsonb(c) ORDER BY conname)::text FROM cons c),'[]'),
    'PK(id); UNIQUE(user_id,client_request_id); six validated CHECKs; no unexpected constraints',
    CASE WHEN NOT EXISTS(SELECT 1 FROM cons WHERE contype='p' AND columns=ARRAY['id']::text[])
      OR NOT EXISTS(SELECT 1 FROM cons WHERE contype='u' AND columns=ARRAY['user_id','client_request_id']::text[] AND NOT condeferrable)
      OR EXISTS(SELECT 1 FROM cons WHERE NOT convalidated)
      OR (SELECT count(*) FROM cons WHERE contype='c')<6 THEN 'FAIL' ELSE 'REVIEW' END,
    'Review CHECK semantics once: user_id nonempty; name length 1..80; snapshot object; canvas_schema_version=1; revision>0; status active/deleted. Inspect extra/FK/deferrable constraints.'
  UNION ALL SELECT '06.indexes',COALESCE((SELECT jsonb_agg(to_jsonb(i) ORDER BY relname)::text FROM idx i),'[]'),
    'Valid PK; unique(user_id,client_request_id); owner_updated(user_id,updated_at DESC) WHERE status=active',
    CASE WHEN (SELECT count(*) FROM idx)<3 OR EXISTS(SELECT 1 FROM idx WHERE NOT indisvalid OR NOT indisready)
      OR NOT EXISTS(SELECT 1 FROM idx WHERE relname='cs_compositions_owner_updated') THEN 'FAIL' ELSE 'REVIEW' END,
    'Names alone are insufficient; approve complete key order and partial predicate once; list includes extra indexes.'
  UNION ALL SELECT '07.policies',COALESCE((SELECT jsonb_agg(to_jsonb(p) ORDER BY policyname)::text FROM policies p),'[]'),
    'No ordinary/public role allow policy required; existing service_role-only policy acceptable',
    CASE WHEN EXISTS(SELECT 1 FROM policies WHERE NOT (roles <@ ARRAY['service_role']::name[])) THEN 'REVIEW'
         WHEN NOT EXISTS(SELECT 1 FROM target) THEN 'FAIL' ELSE 'PASS' END,
    'BYPASSRLS service role needs no allow policy; table privileges remain a separate gate.'
  UNION ALL SELECT '08.table_privilege.'||name||'.'||privilege,
    COALESCE(allowed::text,'missing role/object'),expected::text,
    CASE WHEN allowed IS NOT DISTINCT FROM expected THEN 'PASS' ELSE 'FAIL' END,
    'Explicit role OID + target object OID + ONE privilege; includes PUBLIC and inherited effective access.' FROM effective
  UNION ALL SELECT '09.column_acl',COALESCE((SELECT jsonb_agg(to_jsonb(a) ORDER BY name,grantee_name,privilege_type)::text FROM column_acl a),'[]'),
    'No direct column ACL for PUBLIC/anon/authenticated/service_role',
    CASE WHEN NOT EXISTS(SELECT 1 FROM target) OR EXISTS(SELECT 1 FROM column_acl WHERE grantee=0 OR grantee IN(SELECT oid FROM roles)) THEN 'FAIL'
      WHEN EXISTS(SELECT 1 FROM column_acl) THEN 'REVIEW' ELSE 'PASS' END,
    'Raw attacl, not information_schema.column_privileges which also reflects table grants.'
  UNION ALL SELECT '10.effective_column_privileges',
    COALESCE((SELECT jsonb_agg(to_jsonb(e) ORDER BY name,column_name,privilege)::text FROM column_effective e),'[]'),
    'Ordinary roles all false; service SELECT/INSERT/UPDATE true, REFERENCES false',
    CASE WHEN NOT EXISTS(SELECT 1 FROM cols) OR EXISTS(SELECT 1 FROM roles WHERE oid IS NULL)
      OR EXISTS(SELECT 1 FROM column_effective WHERE allowed IS DISTINCT FROM expected) THEN 'FAIL' ELSE 'PASS' END,
    'Effective privileges include table-level rights; true service column rights need not be explicit column grants.'
  UNION ALL SELECT '11.public_acl',COALESCE((SELECT jsonb_agg(to_jsonb(a))::text FROM table_acl a WHERE grantee=0),'[]'),
    'No PUBLIC table grants',CASE WHEN NOT EXISTS(SELECT 1 FROM target) OR EXISTS(SELECT 1 FROM table_acl WHERE grantee=0) THEN 'FAIL' ELSE 'PASS' END,
    'Default privileges apply when objects are created; current object ACL is authoritative.'
  UNION ALL SELECT '12.complete_table_acl',COALESCE((SELECT jsonb_agg(to_jsonb(a) ORDER BY grantee_name,privilege_type)::text FROM table_acl a),'[]'),
    'Owner rights allowed; application grants minimal; other grantees reviewed',
    CASE WHEN EXISTS(SELECT 1 FROM table_acl a CROSS JOIN target t WHERE a.grantee<>t.relowner AND a.grantee NOT IN(SELECT oid FROM roles WHERE oid IS NOT NULL))
      THEN 'REVIEW' WHEN NOT EXISTS(SELECT 1 FROM target) THEN 'FAIL' ELSE 'PASS' END,
    'Owner ACL can include DELETE/TRUNCATE/MAINTAIN; that is not the service_role ACL.'
  UNION ALL SELECT '13.inheritance',COALESCE((SELECT jsonb_agg(to_jsonb(r) ORDER BY application_role,reachable_role)::text FROM reachable r),'[]'),
    'No application role reaches owner, superuser, or roles with excessive object privileges',
    CASE WHEN NOT EXISTS(SELECT 1 FROM target) OR EXISTS(SELECT 1 FROM roles WHERE oid IS NULL)
      OR EXISTS(SELECT 1 FROM reachable WHERE rolsuper OR is_table_owner OR excess_table OR excess_column OR can_maintain
        OR (application_role<>'service_role' AND (any_repository_privilege OR rolbypassrls))) THEN 'FAIL' ELSE 'PASS' END,
    'MEMBER closure includes self and indirect parents; USAGE separately records immediately inherited access. BYPASSRLS alone grants no table DELETE.'
  UNION ALL SELECT '14.role.'||name,to_jsonb(r)::text,
    CASE WHEN name='service_role' THEN 'exists, non-superuser, BYPASSRLS=true' ELSE 'exists, non-superuser, BYPASSRLS=false' END,
    CASE WHEN oid IS NULL OR rolsuper OR rolbypassrls IS DISTINCT FROM (name='service_role') THEN 'FAIL' ELSE 'PASS' END,
    'Role attributes do not prove the credential actually selects this role.' FROM roles r
  UNION ALL SELECT '15.maintain.'||r.name,
    CASE WHEN c.version<170000 THEN 'not supported before PG17'
         WHEN r.oid IS NULL OR c.object_oid IS NULL THEN 'missing role/object'
         ELSE has_table_privilege(r.oid,c.object_oid,'MAINTAIN')::text END,
    'false on PG17+; not applicable on older versions',
    CASE WHEN r.oid IS NULL OR c.object_oid IS NULL THEN 'FAIL'
         WHEN c.version<170000 THEN 'PASS'
         WHEN has_table_privilege(r.oid,c.object_oid,'MAINTAIN') THEN 'FAIL' ELSE 'PASS' END,
    'Version guard avoids unsupported privilege evaluation on older servers.' FROM roles r CROSS JOIN ctx c
  UNION ALL SELECT '16.schema_usage',
    COALESCE((SELECT has_schema_privilege(oid,'public','USAGE')::text FROM roles WHERE name='service_role'),'missing'),
    'true',CASE WHEN (SELECT has_schema_privilege(oid,'public','USAGE') FROM roles WHERE name='service_role') THEN 'PASS' ELSE 'FAIL' END,
    'Does not change shared schema grants.'
  UNION ALL SELECT '17.repository_permissions',COALESCE((SELECT jsonb_agg(to_jsonb(e) ORDER BY privilege)::text FROM effective e WHERE name='service_role'),'[]'),
    'SELECT/INSERT/UPDATE only; remove() is soft deletion',
    CASE WHEN (SELECT count(*) FROM effective WHERE name='service_role' AND allowed IS NOT DISTINCT FROM expected)=7 THEN 'PASS' ELSE 'FAIL' END,
    'Code writes verified uid; reads and CAS updates filter user_id; SQL cannot prove live REST behavior.'
  UNION ALL SELECT '18.external_admission','Not measured by catalog SQL',
    'Confirmed REST credential role/environment, config approval, live authenticated read and later isolated write tests','REVIEW',
    'Do not treat SQL editor identity, K03 resource tests, or catalog PASS as D04 live end-to-end acceptance.'
)
SELECT check_name,actual,expected,status,explanation FROM results ORDER BY check_name;

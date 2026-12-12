-- 仅适用于D/C受信后端专用的私有Bucket；不适用于其他成员仍需客户端JWT直传/直读的桶。
-- 双桶约束固定 D 桶 ID，仅复用同 ID 且用途和权限兼容的桶。
-- 不改已有策略或平台GRANT，不启用/关闭全局RLS，不向anon/authenticated增加放行。
-- 要求service_role具备BYPASSRLS，不需要新增放行策略；服务端仍必须校验ownerUid和业务授权。
BEGIN;
SET LOCAL row_security = off;
DO $policies$
DECLARE
  target_bucket constant text := 'colorsense-private';
  marker text := 'colorsense:d:k03:20261207:bucket=' || target_bucket;
BEGIN
  IF current_setting('server_version_num')::integer < 100000 THEN
    RAISE EXCEPTION 'RESTRICTIVE requires PostgreSQL 10 or newer';
  END IF;
  IF target_bucket <> 'colorsense-private' THEN
    RAISE EXCEPTION 'Unexpected D bucket';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM storage.buckets WHERE id=target_bucket AND public IS FALSE) THEN
    RAISE EXCEPTION 'Selected private Bucket missing or public flag incompatible';
  END IF;
  IF target_bucket !~ '^[a-zA-Z0-9_-]+$' OR NOT EXISTS (
    SELECT 1 FROM storage.buckets WHERE id=target_bucket
      AND (file_size_limit IS NULL OR file_size_limit>=8388608)
      AND (allowed_mime_types IS NULL OR
           allowed_mime_types @> ARRAY['image/jpeg','image/png','image/webp','image/gif']::text[])
  ) THEN
    RAISE EXCEPTION 'Selected Bucket cannot accept the current Adapter ID or D/C image constraints';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='service_role' AND rolbypassrls AND NOT rolsuper)
     OR (SELECT count(*) FROM pg_roles WHERE rolname IN ('anon','authenticated') AND NOT rolbypassrls AND NOT rolsuper)<>2 THEN
    RAISE EXCEPTION 'Expected Storage API roles/attributes not confirmed';
  END IF;
  IF NOT (has_schema_privilege('service_role','storage','USAGE')
      AND has_table_privilege('service_role','storage.buckets','SELECT')
      AND has_table_privilege('service_role','storage.objects','SELECT')
      AND has_table_privilege('service_role','storage.objects','INSERT')
      AND has_table_privilege('service_role','storage.objects','DELETE')) THEN
    RAISE EXCEPTION 'Storage service privileges missing; verify API role without adding grants';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_class c JOIN pg_roles r ON r.rolname IN ('anon','authenticated')
             WHERE c.oid IN ('storage.objects'::regclass,'storage.buckets'::regclass)
               AND pg_has_role(r.oid,c.relowner,'MEMBER')) THEN
    RAISE EXCEPTION 'Client role has access to Storage ownership';
  END IF;
  IF (SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
      WHERE n.nspname='storage' AND c.relname IN ('buckets','objects') AND c.relrowsecurity)<>2 THEN
    RAISE EXCEPTION 'Platform Storage RLS must already be enabled';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_policy WHERE
      (polrelid='storage.objects'::regclass AND polname='cs_d_k03_private_objects_guard') OR
      (polrelid='storage.buckets'::regclass AND polname='cs_d_k03_private_buckets_guard')) THEN
    RAISE EXCEPTION 'D policy name already exists; compare instead of replacing';
  END IF;
  -- RESTRICTIVE与既有PERMISSIVE结果取AND，防止其他宽泛放行意外暴露选定桶。
  -- 对非选定桶恒为true（包括NULL），不改变其他桶原有策略结果。
  EXECUTE format('CREATE POLICY cs_d_k03_private_objects_guard ON storage.objects
    AS RESTRICTIVE FOR ALL TO anon, authenticated
    USING (bucket_id IS DISTINCT FROM %L) WITH CHECK (bucket_id IS DISTINCT FROM %L)',target_bucket,target_bucket);
  EXECUTE format('CREATE POLICY cs_d_k03_private_buckets_guard ON storage.buckets
    AS RESTRICTIVE FOR ALL TO anon, authenticated
    USING (id IS DISTINCT FROM %L) WITH CHECK (id IS DISTINCT FROM %L)',target_bucket,target_bucket);
  EXECUTE format('COMMENT ON POLICY cs_d_k03_private_objects_guard ON storage.objects IS %L',marker);
  EXECUTE format('COMMENT ON POLICY cs_d_k03_private_buckets_guard ON storage.buckets IS %L',marker);
END;
$policies$;
COMMIT;

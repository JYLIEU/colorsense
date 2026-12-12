-- 仅限本次up成功新建的colorsense-private空桶；复用的既有桶绝不能执行本回滚。
-- 先停止服务并通过Storage API清理文件，绝不手工DELETE storage.objects。
-- 人工核实创建记录后，才将下方确认值改为true；不能仅凭Bucket名称判断归属。
BEGIN;
SET LOCAL row_security = off;
DO $rollback$
DECLARE
  confirm_created_by_this_migration constant boolean := false;
  expected_created_at constant timestamptz := NULL; -- use the exact timestamp recorded at creation
  has_resource_records boolean := false;
BEGIN
  IF NOT confirm_created_by_this_migration OR expected_created_at IS NULL THEN
    RAISE EXCEPTION 'Confirm this migration created this Bucket before enabling rollback';
  END IF;
  PERFORM 1 FROM storage.buckets WHERE id='colorsense-private'
    AND created_at=expected_created_at FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Missing bucket or creation timestamp mismatch';
  END IF;
  IF EXISTS (SELECT 1 FROM storage.objects WHERE bucket_id='colorsense-private') THEN
    RAISE EXCEPTION 'Bucket is not empty; clean objects through Storage API first';
  END IF;
  IF to_regclass('public.cs_resources') IS NOT NULL THEN
    EXECUTE 'SELECT EXISTS(SELECT 1 FROM public.cs_resources WHERE bucket_id=$1 AND state<>$2)'
      INTO has_resource_records USING 'colorsense-private','deleted';
    IF has_resource_records THEN
      RAISE EXCEPTION 'Resource metadata still needs this Bucket; complete cleanup first';
    END IF;
  END IF;
  IF EXISTS (SELECT 1 FROM storage.buckets WHERE id='colorsense-private') AND NOT EXISTS (
    SELECT 1 FROM storage.buckets WHERE id='colorsense-private' AND name='colorsense-private'
      AND public IS FALSE AND file_size_limit=8388608
      AND allowed_mime_types @> ARRAY['image/jpeg','image/png','image/webp','image/gif']::text[]
      AND allowed_mime_types <@ ARRAY['image/jpeg','image/png','image/webp','image/gif']::text[]
  ) THEN
    RAISE EXCEPTION 'Bucket configuration changed; inspect instead of deleting';
  END IF;
  -- 仅删除Bucket配置行；平台若有额外保护而拒绝，则停止，不绕过触发器。
  DELETE FROM storage.buckets WHERE id='colorsense-private' AND created_at=expected_created_at;
  IF NOT FOUND THEN RAISE EXCEPTION 'Bucket deletion not confirmed'; END IF;
END;
$rollback$;
COMMIT;

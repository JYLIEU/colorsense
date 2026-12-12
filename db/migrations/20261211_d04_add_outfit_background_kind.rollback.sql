-- D04 extended -> baseline. Refuse unknown checks, even if all current rows would pass.
BEGIN;
SET LOCAL row_security = off;
DO $migration$
DECLARE
  current_def text;
  current_marker text;
  baseline text;
  extended text;
BEGIN
  IF to_regclass('public.cs_resources') IS NULL THEN
    RAISE EXCEPTION 'Missing K02 public.cs_resources';
  END IF;
  LOCK TABLE public.cs_resources IN ACCESS EXCLUSIVE MODE;
  SELECT pg_get_constraintdef(c.oid), obj_description(c.oid,'pg_constraint')
    INTO STRICT current_def, current_marker
    FROM pg_constraint c JOIN pg_attribute a ON a.attrelid=c.conrelid AND a.attname='kind'
    WHERE c.conrelid='public.cs_resources'::regclass AND c.conname='cs_resources_kind_check'
      AND c.contype='c' AND c.convalidated AND c.conislocal AND c.coninhcount=0
      AND a.atttypid='text'::regtype AND a.attnotnull AND NOT a.attisdropped;
  -- Normalize using the same PostgreSQL version as the target.
  CREATE TEMP TABLE cs_d04_kind_reference (
    kind text NOT NULL,
    CONSTRAINT d04_base CHECK (kind IN ('wardrobe_original','garment_crop','garment_mask','garment_cutout','outfit_cover','outfit_canvas','ai_generated_image','community_image')),
    CONSTRAINT d04_next CHECK (kind IN ('wardrobe_original','garment_crop','garment_mask','garment_cutout','outfit_cover','outfit_canvas','ai_generated_image','community_image','outfit_background'))
  ) ON COMMIT DROP;
  SELECT pg_get_constraintdef(oid) INTO STRICT baseline FROM pg_constraint
    WHERE conrelid='pg_temp.cs_d04_kind_reference'::regclass AND conname='d04_base';
  SELECT pg_get_constraintdef(oid) INTO STRICT extended FROM pg_constraint
    WHERE conrelid='pg_temp.cs_d04_kind_reference'::regclass AND conname='d04_next';
  IF current_def = baseline AND current_marker IS NOT DISTINCT FROM NULL::text THEN
    RETURN;
  END IF;
  IF current_def IS DISTINCT FROM extended OR current_marker IS DISTINCT FROM 'colorsense:d04:20261211:outfit_background:v1' THEN
    RAISE EXCEPTION 'Unexpected resource kind definition or ownership marker';
  END IF;
  IF EXISTS (SELECT 1 FROM public.cs_resources WHERE kind='outfit_background') THEN
    RAISE EXCEPTION 'Background rows remain (including deleted or failed rows); rollback refused';
  END IF;
  ALTER TABLE public.cs_resources DROP CONSTRAINT cs_resources_kind_check RESTRICT;
  EXECUTE 'ALTER TABLE public.cs_resources ADD CONSTRAINT cs_resources_kind_check ' || baseline;
END;
$migration$;
COMMIT;

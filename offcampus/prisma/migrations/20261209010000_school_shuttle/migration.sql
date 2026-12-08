-- The free campus shuttle's name and website, kept in School.settings, so
-- "A free campus shuttle goes here" can link to its routes. (Data only.)
UPDATE "School"
SET "settings" = jsonb_set(COALESCE("settings", '{}'::jsonb), '{shuttle}',
  '{"name": "Marguerite", "url": "https://transportation.stanford.edu/getting-stanford/marguerite"}'::jsonb)
WHERE "slug" = 'stanford';

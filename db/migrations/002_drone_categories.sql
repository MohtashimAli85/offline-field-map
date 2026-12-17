UPDATE places SET category = 'launch_site' WHERE category = 'site';
UPDATE places SET category = 'no_fly' WHERE category = 'hazard';

ALTER TABLE places DROP CONSTRAINT IF EXISTS places_category_check;
ALTER TABLE places
  ADD CONSTRAINT places_category_check
  CHECK (category IN ('launch_site', 'checkpoint', 'no_fly'));

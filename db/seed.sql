INSERT INTO places (name, category, notes, geom) VALUES
  ('Faisal Mosque launch site', 'launch_site', 'Open field near the mosque with clear approach', ST_SetSRID(ST_MakePoint(73.0372, 33.7295), 4326)),
  ('Daman-e-Koh launch site', 'launch_site', 'Hilltop launch with wide valley view', ST_SetSRID(ST_MakePoint(73.0556, 33.7380), 4326)),
  ('Pakistan Monument launch site', 'launch_site', 'Shakarparian ridge launch point', ST_SetSRID(ST_MakePoint(73.0689, 33.6931), 4326)),
  ('Lok Virsa survey point', 'launch_site', 'Museum grounds reference point', ST_SetSRID(ST_MakePoint(73.0724, 33.6907), 4326)),
  ('Rawal Lake north shore launch site', 'launch_site', 'Lakeside launch with clear line of sight', ST_SetSRID(ST_MakePoint(73.1263, 33.7025), 4326)),
  ('F-9 Park launch site', 'launch_site', 'Large open park suitable for takeoff', ST_SetSRID(ST_MakePoint(73.0165, 33.7088), 4326)),
  ('Centaurus Mall checkpoint', 'checkpoint', 'Visual checkpoint above F-8 landmark', ST_SetSRID(ST_MakePoint(73.0498, 33.7077), 4326)),
  ('Blue Area checkpoint', 'checkpoint', 'Commercial corridor checkpoint', ST_SetSRID(ST_MakePoint(73.0710, 33.7180), 4326)),
  ('Saidpur Village launch site', 'launch_site', 'Village edge launch near Margalla foothills', ST_SetSRID(ST_MakePoint(73.0675, 33.7425), 4326)),
  ('Rawalpindi Railway Station checkpoint', 'checkpoint', 'Southern checkpoint for corridor alignment', ST_SetSRID(ST_MakePoint(73.0481, 33.6016), 4326)),
  ('Rawalpindi Cricket Stadium launch site', 'launch_site', 'Open stadium perimeter reference point', ST_SetSRID(ST_MakePoint(73.0766, 33.6518), 4326)),
  ('Zero Point interchange checkpoint', 'checkpoint', 'Major interchange checkpoint', ST_SetSRID(ST_MakePoint(73.0654, 33.6938), 4326)),
  ('Shakarparian Parade Ground checkpoint', 'checkpoint', 'Public ground checkpoint', ST_SetSRID(ST_MakePoint(73.0737, 33.6894), 4326)),
  ('Lake View Park launch site', 'launch_site', 'Recreation area launch beside Rawal Lake', ST_SetSRID(ST_MakePoint(73.1320, 33.7130), 4326)),
  ('PIMS helipad no-fly zone', 'no_fly', 'Hospital helipad and emergency access; keep drones clear', ST_SetSRID(ST_MakePoint(73.0518, 33.7038), 4326));

INSERT INTO areas (name, geom) VALUES
  (
    'F-9 Park survey zone',
    ST_SetSRID(ST_GeomFromGeoJSON('{"type":"Polygon","coordinates":[[[73.0015,33.7178],[73.0315,33.7178],[73.0315,33.7000],[73.0015,33.7000],[73.0015,33.7178]]]}'), 4326)
  ),
  (
    'Shakarparian survey zone',
    ST_SetSRID(ST_GeomFromGeoJSON('{"type":"Polygon","coordinates":[[[73.0600,33.6995],[73.0825,33.6995],[73.0825,33.6845],[73.0600,33.6845],[73.0600,33.6995]]]}'), 4326)
  ),
  (
    'Rawal Lake survey zone',
    ST_SetSRID(ST_GeomFromGeoJSON('{"type":"Polygon","coordinates":[[[73.1100,33.7185],[73.1450,33.7185],[73.1500,33.7050],[73.1400,33.6920],[73.1150,33.6940],[73.1050,33.7070],[73.1100,33.7185]]]}'), 4326)
  );

INSERT INTO routes (name, geom) VALUES
  (
    'Constitution Avenue survey corridor',
    ST_SetSRID(ST_GeomFromGeoJSON('{"type":"LineString","coordinates":[[73.0654,33.6938],[73.0670,33.7005],[73.0690,33.7100],[73.0710,33.7180],[73.0735,33.7260],[73.0765,33.7325]]}'), 4326)
  ),
  (
    'Margalla approach flight path',
    ST_SetSRID(ST_GeomFromGeoJSON('{"type":"LineString","coordinates":[[73.0525,33.7045],[73.0498,33.7077],[73.0450,33.7150],[73.0410,33.7220],[73.0372,33.7295],[73.0430,33.7340],[73.0556,33.7380]]}'), 4326)
  );

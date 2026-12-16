INSERT INTO places (name, category, notes, geom) VALUES
  ('Faisal Mosque', 'site', 'National mosque at the foot of Margalla Hills', ST_SetSRID(ST_MakePoint(73.0372, 33.7295), 4326)),
  ('Daman-e-Koh', 'site', 'Viewpoint overlooking Islamabad', ST_SetSRID(ST_MakePoint(73.0556, 33.7380), 4326)),
  ('Pakistan Monument', 'site', 'National monument on Shakarparian hills', ST_SetSRID(ST_MakePoint(73.0689, 33.6931), 4326)),
  ('Lok Virsa Museum', 'site', 'Heritage museum near Shakarparian', ST_SetSRID(ST_MakePoint(73.0724, 33.6907), 4326)),
  ('Rawal Lake Viewpoint', 'site', 'Scenic point on the north shore of Rawal Lake', ST_SetSRID(ST_MakePoint(73.1263, 33.7025), 4326)),
  ('F-9 Park (Fatima Jinnah Park)', 'site', 'Large urban park in sector F-9', ST_SetSRID(ST_MakePoint(73.0165, 33.7088), 4326)),
  ('Centaurus Mall', 'checkpoint', 'Major mall and landmark in F-8', ST_SetSRID(ST_MakePoint(73.0498, 33.7077), 4326)),
  ('Blue Area Central', 'checkpoint', 'Commercial spine of Islamabad', ST_SetSRID(ST_MakePoint(73.0710, 33.7180), 4326)),
  ('Saidpur Village', 'site', 'Historic village at Margalla foothills', ST_SetSRID(ST_MakePoint(73.0675, 33.7425), 4326)),
  ('Rawalpindi Railway Station', 'checkpoint', 'Main railway station in Rawalpindi', ST_SetSRID(ST_MakePoint(73.0481, 33.6016), 4326)),
  ('Rawalpindi Cricket Stadium', 'site', 'International cricket venue', ST_SetSRID(ST_MakePoint(73.0766, 33.6518), 4326)),
  ('Zero Point Interchange', 'checkpoint', 'Major road interchange near Islamabad Expressway', ST_SetSRID(ST_MakePoint(73.0654, 33.6938), 4326)),
  ('Shakarparian Parade Ground', 'checkpoint', 'Parade ground and public gathering area', ST_SetSRID(ST_MakePoint(73.0737, 33.6894), 4326)),
  ('Lake View Park', 'site', 'Recreation area beside Rawal Lake', ST_SetSRID(ST_MakePoint(73.1320, 33.7130), 4326)),
  ('PIMS Hospital', 'hazard', 'Major hospital; high traffic and emergency access zone', ST_SetSRID(ST_MakePoint(73.0518, 33.7038), 4326));

INSERT INTO areas (name, geom) VALUES
  (
    'F-9 Park Boundary',
    ST_SetSRID(ST_GeomFromGeoJSON('{"type":"Polygon","coordinates":[[[73.0015,33.7178],[73.0315,33.7178],[73.0315,33.7000],[73.0015,33.7000],[73.0015,33.7178]]]}'), 4326)
  ),
  (
    'Shakarparian / National Monuments Area',
    ST_SetSRID(ST_GeomFromGeoJSON('{"type":"Polygon","coordinates":[[[73.0600,33.6995],[73.0825,33.6995],[73.0825,33.6845],[73.0600,33.6845],[73.0600,33.6995]]]}'), 4326)
  ),
  (
    'Rawal Lake Zone',
    ST_SetSRID(ST_GeomFromGeoJSON('{"type":"Polygon","coordinates":[[[73.1100,33.7185],[73.1450,33.7185],[73.1500,33.7050],[73.1400,33.6920],[73.1150,33.6940],[73.1050,33.7070],[73.1100,33.7185]]]}'), 4326)
  );

INSERT INTO routes (name, geom) VALUES
  (
    'Constitution Avenue Segment',
    ST_SetSRID(ST_GeomFromGeoJSON('{"type":"LineString","coordinates":[[73.0654,33.6938],[73.0670,33.7005],[73.0690,33.7100],[73.0710,33.7180],[73.0735,33.7260],[73.0765,33.7325]]}'), 4326)
  ),
  (
    'Faisal Avenue to Daman-e-Koh Approach',
    ST_SetSRID(ST_GeomFromGeoJSON('{"type":"LineString","coordinates":[[73.0498,33.7077],[73.0450,33.7150],[73.0410,33.7220],[73.0372,33.7295],[73.0430,33.7340],[73.0556,33.7380]]}'), 4326)
  );

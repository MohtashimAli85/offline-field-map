CREATE EXTENSION IF NOT EXISTS postgis;

CREATE TABLE IF NOT EXISTS places (
  id serial PRIMARY KEY,
  name text NOT NULL,
  category text NOT NULL CHECK (category IN ('site', 'checkpoint', 'hazard')),
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  geom geometry(Point, 4326) NOT NULL
);

CREATE TABLE IF NOT EXISTS areas (
  id serial PRIMARY KEY,
  name text NOT NULL,
  geom geometry(Polygon, 4326) NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS routes (
  id serial PRIMARY KEY,
  name text NOT NULL,
  geom geometry(LineString, 4326) NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS places_geom_gist ON places USING GIST (geom);
CREATE INDEX IF NOT EXISTS areas_geom_gist ON areas USING GIST (geom);
CREATE INDEX IF NOT EXISTS routes_geom_gist ON routes USING GIST (geom);

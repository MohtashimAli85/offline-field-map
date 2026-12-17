export type Point = [number, number];

export type GeoJsonGeometry = {
  type: string;
  coordinates: unknown;
};

export type Feature<P = Record<string, unknown>> = {
  type: 'Feature';
  id?: number | string;
  geometry: GeoJsonGeometry;
  properties: P;
};

export type FeatureCollection<P = Record<string, unknown>> = {
  type: 'FeatureCollection';
  features: Feature<P>[];
};

export type PlaceCategory = 'launch_site' | 'checkpoint' | 'no_fly';

export type PlaceProperties = {
  name: string;
  category: PlaceCategory;
  notes?: string | null;
};

export type AreaProperties = {
  name: string;
  area_m2: number;
};

export type RouteProperties = {
  name: string;
  length_m: number;
};

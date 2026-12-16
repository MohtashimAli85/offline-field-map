export type GeoJsonGeometry = {
  type: string;
  coordinates: unknown;
};

export type FeatureRow = {
  id: number;
  name: string;
  geometry: GeoJsonGeometry;
  [key: string]: unknown;
};

export type PlaceRow = FeatureRow & {
  category: string;
  notes: string | null;
  created_at: Date;
  distance_m?: number;
};

export type AreaRow = FeatureRow & {
  created_at: Date;
  area_m2: number;
};

export type RouteRow = FeatureRow & {
  created_at: Date;
  length_m: number;
};

export function toFeature(row: FeatureRow) {
  const { id, geometry, ...properties } = row;
  return {
    type: 'Feature' as const,
    id,
    geometry,
    properties,
  };
}

export function toFeatureCollection(rows: FeatureRow[]) {
  return {
    type: 'FeatureCollection' as const,
    features: rows.map(toFeature),
  };
}

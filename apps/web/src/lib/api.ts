const API_URL =
  process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, '') ?? 'http://localhost:4000';

export class ApiError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ApiError';
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_URL}${path}`, init);
  if (!response.ok) {
    let message = `Request failed (${response.status})`;
    try {
      const body = (await response.json()) as { message?: string | string[] };
      if (body.message) {
        message = Array.isArray(body.message)
          ? body.message.join(', ')
          : body.message;
      }
    } catch {
      message = `${message}: ${response.statusText}`;
    }
    throw new ApiError(message);
  }
  return response.json() as Promise<T>;
}

export const api = {
  places(params?: { bbox?: string; category?: string }) {
    const search = new URLSearchParams();
    if (params?.bbox) search.set('bbox', params.bbox);
    if (params?.category) search.set('category', params.category);
    const query = search.toString();
    return request<import('./types').FeatureCollection<import('./types').PlaceProperties>>(
      `/places${query ? `?${query}` : ''}`,
    );
  },
  near(lat: number, lng: number, radius: number) {
    const search = new URLSearchParams({
      lat: String(lat),
      lng: String(lng),
      radius: String(radius),
    });
    return request<
      import('./types').FeatureCollection<
        import('./types').PlaceProperties & { distance_m: number }
      >
    >(`/places/near?${search.toString()}`);
  },
  createPlace(body: {
    name: string;
    category: string;
    notes?: string;
    lng: number;
    lat: number;
  }) {
    return request<import('./types').Feature<import('./types').PlaceProperties>>(
      '/places',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      },
    );
  },
  deletePlace(id: number) {
    return request<{ deleted: boolean; id: number }>(`/places/${id}`, { method: 'DELETE' });
  },
  areas() {
    return request<import('./types').FeatureCollection<import('./types').AreaProperties>>(
      '/areas',
    );
  },
  createArea(body: { name: string; geometry: import('./types').GeoJsonGeometry }) {
    return request<import('./types').Feature<import('./types').AreaProperties>>(
      '/areas',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      },
    );
  },
  areasPlaces(id: number) {
    return request<import('./types').FeatureCollection<import('./types').PlaceProperties>>(
      `/areas/${id}/places`,
    );
  },
  deleteArea(id: number) {
    return request<{ deleted: boolean; id: number }>(`/areas/${id}`, { method: 'DELETE' });
  },
  routes() {
    return request<import('./types').FeatureCollection<import('./types').RouteProperties>>(
      '/routes',
    );
  },
  createRoute(body: { name: string; geometry: import('./types').GeoJsonGeometry }) {
    return request<import('./types').Feature<import('./types').RouteProperties>>(
      '/routes',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      },
    );
  },
  conflicts(id: number) {
    return request<import('./types').FeatureCollection<import('./types').PlaceProperties>>(
      `/routes/${id}/conflicts`,
    );
  },
  deleteRoute(id: number) {
    return request<{ deleted: boolean; id: number }>(`/routes/${id}`, { method: 'DELETE' });
  },
};

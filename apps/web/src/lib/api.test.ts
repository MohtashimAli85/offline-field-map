import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.stubEnv('NEXT_PUBLIC_API_URL', 'http://example.test/');

const { api, ApiError } = await import('./api');

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('api client', () => {
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    fetchMock = vi.fn().mockResolvedValue(
      jsonResponse({ type: 'FeatureCollection', features: [] }),
    );
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('builds the places query string from params', async () => {
    await api.places({ bbox: '1,2,3,4', category: 'launch_site' });
    expect(fetchMock).toHaveBeenCalledWith(
      'http://example.test/places?bbox=1%2C2%2C3%2C4&category=launch_site',
      undefined,
    );
  });

  it('builds the near query string', async () => {
    await api.near(33.7, 73, 2000);
    expect(fetchMock).toHaveBeenCalledWith(
      'http://example.test/places/near?lat=33.7&lng=73&radius=2000',
      undefined,
    );
  });

  it('posts a place as JSON', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ type: 'Feature', properties: {} }, 201));
    await api.createPlace({
      name: 'Test',
      category: 'launch_site',
      lng: 73,
      lat: 33.7,
    });
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('http://example.test/places');
    expect(init.method).toBe('POST');
    expect(JSON.parse(init.body as string)).toEqual({
      name: 'Test',
      category: 'launch_site',
      lng: 73,
      lat: 33.7,
    });
  });

  it('throws ApiError with the server message', async () => {
    fetchMock.mockImplementation(() =>
      Promise.resolve(jsonResponse({ message: 'bad input' }, 400)),
    );
    await expect(api.areas()).rejects.toThrow(ApiError);
    await expect(api.areas()).rejects.toThrow('bad input');
  });
});

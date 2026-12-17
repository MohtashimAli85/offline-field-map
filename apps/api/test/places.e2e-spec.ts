import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { createApp } from '../src/app';

type Feature = {
  id: number;
  properties: { name: string; distance_m?: number };
};

describe('places (e2e)', () => {
  let app: INestApplication;

  beforeAll(async () => {
    app = await createApp();
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('filters places by bbox', async () => {
    const response = await request(app.getHttpServer())
      .get('/places?bbox=73.04,33.59,73.09,33.66')
      .expect(200);
    const features = response.body.features as Feature[];
    const names = features.map((feature) => feature.properties.name);
    expect(response.body.type).toBe('FeatureCollection');
    expect(names).toContain('Rawalpindi Railway Station checkpoint');
    expect(names).not.toContain('Faisal Mosque launch site');
  });

  it('filters places by category', async () => {
    const response = await request(app.getHttpServer())
      .get('/places?category=no_fly')
      .expect(200);
    const features = response.body.features as Feature[];
    expect(features).toHaveLength(1);
    expect(features[0].properties.name).toBe('PIMS helipad no-fly zone');
  });

  it('returns nearest places first with numeric distance_m', async () => {
    const response = await request(app.getHttpServer())
      .get('/places/near?lat=33.7295&lng=73.0372&radius=3000')
      .expect(200);
    const features = response.body.features as Feature[];
    expect(features.length).toBeGreaterThan(1);
    expect(features[0].properties.name).toBe('Faisal Mosque launch site');
    for (const feature of features) {
      expect(typeof feature.properties.distance_m).toBe('number');
    }
    const distances = features.map((feature) => feature.properties.distance_m as number);
    expect(distances).toEqual([...distances].sort((a, b) => a - b));
  });

  it('rejects a radius above 50000', async () => {
    await request(app.getHttpServer())
      .get('/places/near?lat=33.7295&lng=73.0372&radius=50001')
      .expect(400);
  });

  it('rejects an invalid latitude', async () => {
    await request(app.getHttpServer())
      .get('/places/near?lat=100&lng=73.0372&radius=3000')
      .expect(400);
  });

  it('creates and deletes a place', async () => {
    const created = await request(app.getHttpServer())
      .post('/places')
      .send({ name: 'E2E Test Place', category: 'launch_site', lng: 73.02, lat: 33.71 })
      .expect(201);
    expect(created.body.type).toBe('Feature');
    expect(created.body.properties.name).toBe('E2E Test Place');

    const id = created.body.id as number;
    await request(app.getHttpServer()).delete(`/places/${id}`).expect(200);
    await request(app.getHttpServer()).delete(`/places/${id}`).expect(404);
  });
});

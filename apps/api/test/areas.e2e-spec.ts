import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { createApp } from '../src/app';

type Feature = {
  id: number;
  properties: { name: string; area_m2?: number };
};

describe('areas (e2e)', () => {
  let app: INestApplication;

  beforeAll(async () => {
    app = await createApp();
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('returns numeric area_m2 values', async () => {
    const response = await request(app.getHttpServer()).get('/areas').expect(200);
    const features = response.body.features as Feature[];
    expect(features.length).toBeGreaterThan(0);
    for (const feature of features) {
      expect(typeof feature.properties.area_m2).toBe('number');
    }
  });

  it('rejects an invalid polygon', async () => {
    await request(app.getHttpServer())
      .post('/areas')
      .send({
        name: 'Self intersecting',
        geometry: {
          type: 'Polygon',
          coordinates: [
            [
              [73.0, 33.7],
              [73.02, 33.72],
              [73.02, 33.7],
              [73.0, 33.72],
              [73.0, 33.7],
            ],
          ],
        },
      })
      .expect(400);
  });

  it('lists places inside an area', async () => {
    const response = await request(app.getHttpServer())
      .get('/areas/1/places')
      .expect(200);
    const names = (response.body.features as Feature[]).map(
      (feature) => feature.properties.name,
    );
    expect(names).toContain('F-9 Park (Fatima Jinnah Park)');
  });
});

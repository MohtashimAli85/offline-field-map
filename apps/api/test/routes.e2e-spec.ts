import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { createApp } from '../src/app';

type Feature = {
  id: number;
  properties: { name: string; length_m?: number; category?: string };
};

describe('routes (e2e)', () => {
  let app: INestApplication;

  beforeAll(async () => {
    app = await createApp();
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('returns numeric length_m values', async () => {
    const response = await request(app.getHttpServer()).get('/routes').expect(200);
    const features = response.body.features as Feature[];
    expect(features.length).toBeGreaterThan(0);
    for (const feature of features) {
      expect(typeof feature.properties.length_m).toBe('number');
    }
  });

  it('returns no-fly conflicts for a route that passes near a no-fly point', async () => {
    const created = await request(app.getHttpServer())
      .post('/routes')
      .send({
        name: 'Conflict test path',
        geometry: {
          type: 'LineString',
          coordinates: [
            [73.0518, 33.7038],
            [73.055, 33.706],
          ],
        },
      })
      .expect(201);

    const response = await request(app.getHttpServer())
      .get(`/routes/${created.body.id}/conflicts`)
      .expect(200);

    const names = (response.body.features as Feature[]).map((feature) => feature.properties.name);
    expect(names).toContain('PIMS helipad no-fly zone');
  });

  it('returns no conflicts for a route far from no-fly points', async () => {
    const created = await request(app.getHttpServer())
      .post('/routes')
      .send({
        name: 'Clear test path',
        geometry: {
          type: 'LineString',
          coordinates: [
            [72.9, 33.55],
            [72.91, 33.56],
          ],
        },
      })
      .expect(201);

    const response = await request(app.getHttpServer())
      .get(`/routes/${created.body.id}/conflicts`)
      .expect(200);

    expect(response.body.features).toHaveLength(0);
  });
});

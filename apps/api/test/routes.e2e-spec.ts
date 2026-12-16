import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { createApp } from '../src/app';

type Feature = {
  properties: { name: string; length_m?: number };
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
});

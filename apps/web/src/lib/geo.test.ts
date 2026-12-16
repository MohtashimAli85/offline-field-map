import { describe, expect, it } from 'vitest';
import { bboxFromBounds, formatKm } from './geo';

describe('geo helpers', () => {
  it('builds a bbox in minLng,minLat,maxLng,maxLat order', () => {
    expect(
      bboxFromBounds({
        getWest: () => 72.8500004,
        getSouth: () => 33.5000004,
        getEast: () => 73.2499996,
        getNorth: () => 33.7999996,
      }),
    ).toBe('72.850000,33.500000,73.250000,33.800000');
  });

  it('formats metres as kilometres', () => {
    expect(formatKm(1948.45)).toBe('1.95 km');
    expect(formatKm(0)).toBe('0.00 km');
  });
});

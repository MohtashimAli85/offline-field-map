export type MapBounds = {
  getWest: () => number;
  getSouth: () => number;
  getEast: () => number;
  getNorth: () => number;
};

export function bboxFromBounds(bounds: MapBounds): string {
  return [
    bounds.getWest().toFixed(6),
    bounds.getSouth().toFixed(6),
    bounds.getEast().toFixed(6),
    bounds.getNorth().toFixed(6),
  ].join(',');
}

export function formatKm(metres: number): string {
  return `${(metres / 1000).toFixed(2)} km`;
}

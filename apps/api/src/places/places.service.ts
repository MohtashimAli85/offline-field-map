import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Pool } from 'pg';
import { DB_POOL } from '../db.module';
import { toFeature, toFeatureCollection, PlaceRow } from '../common/geojson';
import { CreatePlaceDto } from './dto';

function parseBbox(bbox: string): [number, number, number, number] {
  const parts = bbox.split(',').map((p) => Number(p.trim()));
  if (parts.length !== 4 || parts.some((n) => !Number.isFinite(n))) {
    throw new BadRequestException('bbox must be minLng,minLat,maxLng,maxLat');
  }
  const [minLng, minLat, maxLng, maxLat] = parts;
  if (minLng < -180 || maxLng > 180 || minLat < -90 || maxLat > 90) {
    throw new BadRequestException('bbox coordinates out of range');
  }
  if (minLng > maxLng || minLat > maxLat) {
    throw new BadRequestException('bbox min values must be <= max values');
  }
  return [minLng, minLat, maxLng, maxLat];
}

@Injectable()
export class PlacesService {
  constructor(@Inject(DB_POOL) private readonly pool: Pool) {}

  async list(bbox?: string, category?: string) {
    const conditions: string[] = [];
    const values: unknown[] = [];

    if (bbox) {
      const [minLng, minLat, maxLng, maxLat] = parseBbox(bbox);
      values.push(minLng, minLat, maxLng, maxLat);
      const i = values.length - 3;
      conditions.push(
        `geom && ST_MakeEnvelope($${i}, $${i + 1}, $${i + 2}, $${i + 3}, 4326)`,
      );
    }

    if (category) {
      values.push(category);
      conditions.push(`category = $${values.length}`);
    }

    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const result = await this.pool.query<PlaceRow>(
      `SELECT id, name, category, notes, created_at,
              ST_AsGeoJSON(geom)::json AS geometry
       FROM places
       ${where}
       ORDER BY id DESC`,
      values,
    );
    return toFeatureCollection(result.rows);
  }

  async near(lat: number, lng: number, radius: number) {
    const result = await this.pool.query<PlaceRow>(
      `SELECT id, name, category, notes, created_at,
              ST_AsGeoJSON(geom)::json AS geometry,
              ROUND(ST_Distance(geom::geography, ST_SetSRID(ST_MakePoint($1, $2), 4326)::geography)::numeric, 2)::float8 AS distance_m
       FROM places
       WHERE ST_DWithin(geom::geography, ST_SetSRID(ST_MakePoint($1, $2), 4326)::geography, $3)
       ORDER BY distance_m ASC`,
      [lng, lat, radius],
    );
    return toFeatureCollection(result.rows);
  }

  async create(dto: CreatePlaceDto) {
    const result = await this.pool.query<PlaceRow>(
      `INSERT INTO places (name, category, notes, geom)
       VALUES ($1, $2, $3, ST_SetSRID(ST_MakePoint($4, $5), 4326))
       RETURNING id, name, category, notes, created_at, ST_AsGeoJSON(geom)::json AS geometry`,
      [dto.name, dto.category, dto.notes ?? null, dto.lng, dto.lat],
    );
    return toFeature(result.rows[0]);
  }

  async remove(id: number) {
    const result = await this.pool.query('DELETE FROM places WHERE id = $1 RETURNING id', [id]);
    if (result.rowCount === 0) {
      throw new NotFoundException(`Place ${id} not found`);
    }
    return { deleted: true, id };
  }
}

import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Pool } from 'pg';
import { DB_POOL } from '../db.module';
import { toFeature, toFeatureCollection, AreaRow, PlaceRow } from '../common/geojson';
import { CreateAreaDto } from './dto';

@Injectable()
export class AreasService {
  constructor(@Inject(DB_POOL) private readonly pool: Pool) {}

  async list() {
    const result = await this.pool.query<AreaRow>(
      `SELECT id, name, created_at,
              ST_AsGeoJSON(geom)::json AS geometry,
              ROUND(ST_Area(geom::geography)::numeric, 2)::float8 AS area_m2
       FROM areas
       ORDER BY id DESC`,
    );
    return toFeatureCollection(result.rows);
  }

  async create(dto: CreateAreaDto) {
    if (dto.geometry['type'] !== 'Polygon') {
      throw new BadRequestException('geometry must be a GeoJSON Polygon');
    }
    const geojson = JSON.stringify(dto.geometry);
    const valid = await this.pool.query<{ valid: boolean; reason: string | null }>(
      `SELECT ST_IsValid(ST_SetSRID(ST_GeomFromGeoJSON($1), 4326)) AS valid,
              ST_IsValidReason(ST_SetSRID(ST_GeomFromGeoJSON($1), 4326)) AS reason`,
      [geojson],
    );
    if (!valid.rows[0].valid) {
      throw new BadRequestException(
        `Invalid polygon: ${valid.rows[0].reason ?? 'unknown reason'}`,
      );
    }
    const result = await this.pool.query<AreaRow>(
      `INSERT INTO areas (name, geom)
       VALUES ($1, ST_SetSRID(ST_GeomFromGeoJSON($2), 4326))
       RETURNING id, name, created_at,
                 ST_AsGeoJSON(geom)::json AS geometry,
                 ROUND(ST_Area(geom::geography)::numeric, 2)::float8 AS area_m2`,
      [dto.name, geojson],
    );
    return toFeature(result.rows[0]);
  }

  async placesInside(id: number) {
    const area = await this.pool.query('SELECT id FROM areas WHERE id = $1', [id]);
    if (area.rowCount === 0) {
      throw new NotFoundException(`Area ${id} not found`);
    }
    const result = await this.pool.query<PlaceRow>(
      `SELECT p.id, p.name, p.category, p.notes, p.created_at,
              ST_AsGeoJSON(p.geom)::json AS geometry
       FROM places p
       JOIN areas a ON ST_Within(p.geom, a.geom)
       WHERE a.id = $1
       ORDER BY p.name ASC`,
      [id],
    );
    return toFeatureCollection(result.rows);
  }

  async remove(id: number) {
    const result = await this.pool.query('DELETE FROM areas WHERE id = $1 RETURNING id', [id]);
    if (result.rowCount === 0) {
      throw new NotFoundException(`Area ${id} not found`);
    }
    return { deleted: true, id };
  }
}

import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { Pool } from 'pg';
import { DB_POOL } from '../db.module';
import { toFeature, toFeatureCollection, PlaceRow, RouteRow } from '../common/geojson';
import { CreateRouteDto } from './dto';

@Injectable()
export class RoutesService {
  constructor(@Inject(DB_POOL) private readonly pool: Pool) {}

  async list() {
    const result = await this.pool.query<RouteRow>(
      `SELECT id, name, created_at,
              ST_AsGeoJSON(geom)::json AS geometry,
              ROUND(ST_Length(geom::geography)::numeric, 2)::float8 AS length_m
       FROM routes
       ORDER BY id DESC`,
    );
    return toFeatureCollection(result.rows);
  }

  async create(dto: CreateRouteDto) {
    if (dto.geometry['type'] !== 'LineString') {
      throw new BadRequestException('geometry must be a GeoJSON LineString');
    }
    const geojson = JSON.stringify(dto.geometry);
    const result = await this.pool.query<RouteRow>(
      `INSERT INTO routes (name, geom)
       VALUES ($1, ST_SetSRID(ST_GeomFromGeoJSON($2), 4326))
       RETURNING id, name, created_at,
                 ST_AsGeoJSON(geom)::json AS geometry,
                 ROUND(ST_Length(geom::geography)::numeric, 2)::float8 AS length_m`,
      [dto.name, geojson],
    );
    return toFeature(result.rows[0]);
  }

  async conflicts(id: number) {
    const route = await this.pool.query('SELECT id FROM routes WHERE id = $1', [id]);
    if (route.rowCount === 0) {
      throw new NotFoundException(`Route ${id} not found`);
    }
    const result = await this.pool.query<PlaceRow>(
      `SELECT p.id, p.name, p.category, p.notes, p.created_at,
              ST_AsGeoJSON(p.geom)::json AS geometry
       FROM places p
       JOIN routes r ON ST_DWithin(r.geom::geography, p.geom::geography, 300)
       WHERE r.id = $1 AND p.category = 'no_fly'
       ORDER BY p.name ASC`,
      [id],
    );
    return toFeatureCollection(result.rows);
  }

  async remove(id: number) {
    const result = await this.pool.query('DELETE FROM routes WHERE id = $1 RETURNING id', [id]);
    if (result.rowCount === 0) {
      throw new NotFoundException(`Route ${id} not found`);
    }
    return { deleted: true, id };
  }
}

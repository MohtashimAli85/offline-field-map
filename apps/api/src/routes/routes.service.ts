import { BadRequestException, Inject, Injectable } from '@nestjs/common';
import { Pool } from 'pg';
import { DB_POOL } from '../db.module';
import { toFeature, toFeatureCollection, RouteRow } from '../common/geojson';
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
}

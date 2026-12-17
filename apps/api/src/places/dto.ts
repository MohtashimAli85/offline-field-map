import { Transform, Type } from 'class-transformer';
import {
  IsIn,
  IsLatitude,
  IsLongitude,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  Min,
} from 'class-validator';

export class BboxQueryDto {
  @IsOptional()
  @IsString()
  bbox?: string;

  @IsOptional()
  @IsIn(['launch_site', 'checkpoint', 'no_fly'])
  category?: string;
}

export class NearQueryDto {
  @Type(() => Number)
  @IsLatitude()
  lat!: number;

  @Type(() => Number)
  @IsLongitude()
  lng!: number;

  @Type(() => Number)
  @IsNumber()
  @Min(1)
  @Max(50000)
  radius!: number;
}

export class CreatePlaceDto {
  @IsString()
  @IsNotEmpty()
  name!: string;

  @IsIn(['launch_site', 'checkpoint', 'no_fly'])
  category!: string;

  @IsOptional()
  @IsString()
  notes?: string;

  @Type(() => Number)
  @IsLongitude()
  lng!: number;

  @Type(() => Number)
  @IsLatitude()
  lat!: number;
}

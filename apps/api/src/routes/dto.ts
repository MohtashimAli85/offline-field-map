import { IsNotEmpty, IsObject, IsString } from 'class-validator';

export class CreateRouteDto {
  @IsString()
  @IsNotEmpty()
  name!: string;

  @IsObject()
  geometry!: Record<string, unknown>;
}

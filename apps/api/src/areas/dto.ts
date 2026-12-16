import { IsNotEmpty, IsObject, IsString } from 'class-validator';

export class CreateAreaDto {
  @IsString()
  @IsNotEmpty()
  name!: string;

  @IsObject()
  geometry!: Record<string, unknown>;
}

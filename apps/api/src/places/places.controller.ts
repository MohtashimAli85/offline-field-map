import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Post,
  Query,
} from '@nestjs/common';
import { BboxQueryDto, CreatePlaceDto, NearQueryDto } from './dto';
import { PlacesService } from './places.service';

@Controller('places')
export class PlacesController {
  constructor(private readonly places: PlacesService) {}

  @Get()
  list(@Query() query: BboxQueryDto) {
    return this.places.list(query.bbox, query.category);
  }

  @Get('near')
  near(@Query() query: NearQueryDto) {
    return this.places.near(query.lat, query.lng, query.radius);
  }

  @Post()
  create(@Body() body: CreatePlaceDto) {
    return this.places.create(body);
  }

  @Delete(':id')
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.places.remove(id);
  }
}

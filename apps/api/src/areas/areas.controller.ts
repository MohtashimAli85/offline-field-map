import { Body, Controller, Delete, Get, Param, ParseIntPipe, Post } from '@nestjs/common';
import { AreasService } from './areas.service';
import { CreateAreaDto } from './dto';

@Controller('areas')
export class AreasController {
  constructor(private readonly areas: AreasService) {}

  @Get()
  list() {
    return this.areas.list();
  }

  @Post()
  create(@Body() body: CreateAreaDto) {
    return this.areas.create(body);
  }

  @Get(':id/places')
  placesInside(@Param('id', ParseIntPipe) id: number) {
    return this.areas.placesInside(id);
  }

  @Delete(':id')
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.areas.remove(id);
  }
}

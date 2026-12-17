import { Body, Controller, Delete, Get, Param, ParseIntPipe, Post } from '@nestjs/common';
import { CreateRouteDto } from './dto';
import { RoutesService } from './routes.service';

@Controller('routes')
export class RoutesController {
  constructor(private readonly routes: RoutesService) {}

  @Get()
  list() {
    return this.routes.list();
  }

  @Post()
  create(@Body() body: CreateRouteDto) {
    return this.routes.create(body);
  }

  @Get(':id/conflicts')
  conflicts(@Param('id', ParseIntPipe) id: number) {
    return this.routes.conflicts(id);
  }

  @Delete(':id')
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.routes.remove(id);
  }
}

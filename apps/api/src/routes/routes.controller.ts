import { Body, Controller, Get, Post } from '@nestjs/common';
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
}

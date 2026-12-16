import { Module } from '@nestjs/common';
import { DbModule } from './db.module';
import { PlacesModule } from './places/places.module';
import { AreasModule } from './areas/areas.module';
import { RoutesModule } from './routes/routes.module';

@Module({
  imports: [DbModule, PlacesModule, AreasModule, RoutesModule],
})
export class AppModule {}

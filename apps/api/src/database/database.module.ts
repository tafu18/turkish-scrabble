import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { User } from './entities/user.entity';
import { GameHistory } from './entities/game-history.entity';

@Module({
  imports: [
    TypeOrmModule.forRoot({
      type: 'postgres',
      host: process.env.DB_HOST || 'localhost',
      port: parseInt(process.env.DB_PORT || '5432', 10),
      username: process.env.DB_USER || 'gameuser',
      password: process.env.DB_PASSWORD || 'gamepassword',
      database: process.env.DB_NAME || 'gamedb',
      entities: [User, GameHistory],
      synchronize: true, // Auto create schemas in dev environment
    }),
    TypeOrmModule.forFeature([User, GameHistory]),
  ],
  exports: [TypeOrmModule],
})
export class DatabaseModule {}

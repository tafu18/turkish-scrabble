import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { GameService } from './game.service';
import { GameGateway } from './game.gateway';
import { RedisModule } from '../redis/redis.module';
import { User } from '../database/entities/user.entity';
import { GameHistory } from '../database/entities/game-history.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([User, GameHistory]),
    RedisModule,
  ],
  providers: [GameService, GameGateway],
  exports: [GameService],
})
export class GameModule {}


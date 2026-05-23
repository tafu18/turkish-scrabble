import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import Redis from 'ioredis';

@Injectable()
export class RedisService implements OnModuleInit, OnModuleDestroy {
  private client: Redis;

  onModuleInit() {
    this.client = new Redis({
      host: process.env.REDIS_HOST || 'localhost',
      port: parseInt(process.env.REDIS_PORT || '6379', 10),
    });
  }

  onModuleDestroy() {
    this.client.disconnect();
  }

  async getGameState(roomId: string): Promise<any | null> {
    const data = await this.client.get(`game:${roomId}`);
    return data ? JSON.parse(data) : null;
  }

  async saveGameState(roomId: string, gameState: any): Promise<void> {
    await this.client.set(`game:${roomId}`, JSON.stringify(gameState), 'EX', 86400); // 1 day TTL
  }

  async deleteGameState(roomId: string): Promise<void> {
    await this.client.del(`game:${roomId}`);
  }

  async getAllActiveRoomIds(): Promise<string[]> {
    const keys = await this.client.keys('game:*');
    return keys.map(k => k.replace('game:', ''));
  }

  async setSession(sessionId: string, data: { username: string; roomId: string; socketId: string }): Promise<void> {
    await this.client.set(`session:${sessionId}`, JSON.stringify(data), 'EX', 7200); // 2 hours reconnection window
  }

  async getSession(sessionId: string): Promise<{ username: string; roomId: string; socketId: string } | null> {
    const data = await this.client.get(`session:${sessionId}`);
    return data ? JSON.parse(data) : null;
  }
}

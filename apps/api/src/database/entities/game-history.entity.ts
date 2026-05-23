import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn } from 'typeorm';

@Entity('game_histories')
export class GameHistory {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  roomId: string;

  @Column({ nullable: true })
  winnerId: string;

  @Column({ nullable: true })
  winnerName: string;

  @Column('jsonb')
  scores: Record<string, number>; // Stores player final scores: { "username": score }

  @CreateDateColumn()
  createdAt: Date;

  @Column({ type: 'timestamp', default: () => 'CURRENT_TIMESTAMP' })
  endedAt: Date;
}

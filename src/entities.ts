import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  OneToMany,
  PrimaryColumn,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

@Entity()
export class Participant {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 40 })
  aka: string;

  @Index({ unique: true })
  @Column({ type: 'varchar', length: 40 })
  akaNormalized: string;

  @CreateDateColumn()
  createdAt: Date;

  @OneToMany(() => Session, (session) => session.participant)
  sessions: Session[];

  @OneToMany(() => Nomination, (nomination) => nomination.participant)
  nominations: Nomination[];

  @OneToMany(() => Vote, (vote) => vote.participant)
  votes: Vote[];
}

@Entity()
export class Admin {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index({ unique: true })
  @Column({ type: 'varchar', length: 40 })
  username: string;

  @Column({ type: 'varchar', length: 100 })
  passwordHash: string;

  @OneToMany(() => Session, (session) => session.admin)
  sessions: Session[];
}

@Entity()
export class Session {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index({ unique: true })
  @Column({ type: 'varchar', length: 64 })
  token: string;

  @Column({ type: 'uuid', nullable: true })
  participantId: string | null;

  @ManyToOne(() => Participant, (participant) => participant.sessions, {
    nullable: true,
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'participantId' })
  participant: Participant | null;

  @Column({ type: 'uuid', nullable: true })
  adminId: string | null;

  @ManyToOne(() => Admin, (admin) => admin.sessions, {
    nullable: true,
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'adminId' })
  admin: Admin | null;

  @Column()
  expiresAt: Date;

  @CreateDateColumn()
  createdAt: Date;
}

@Entity()
export class Event {
  @PrimaryColumn()
  id: number;

  @Column({ type: 'varchar', length: 20, default: 'nominations' })
  phase: string;

  @Column({ default: true })
  processOpen: boolean;
}

@Entity()
export class Category {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index({ unique: true })
  @Column({ type: 'varchar', length: 40 })
  slug: string;

  @Column({ type: 'varchar', length: 80 })
  name: string;

  @Column()
  sortOrder: number;

  @Column({ default: false })
  isMention: boolean;

  @OneToMany(() => Nominee, (nominee) => nominee.category)
  nominees: Nominee[];

  @OneToMany(() => Nomination, (nomination) => nomination.category)
  nominations: Nomination[];

  @OneToMany(() => Finalist, (finalist) => finalist.category)
  finalists: Finalist[];

  @OneToMany(() => Vote, (vote) => vote.category)
  votes: Vote[];
}

@Entity()
@Index(['categoryId', 'nameNormalized'], { unique: true })
export class Nominee {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  categoryId: string;

  @ManyToOne(() => Category, (category) => category.nominees, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'categoryId' })
  category: Category;

  @Column({ type: 'varchar', length: 40 })
  name: string;

  @Column({ type: 'varchar', length: 40 })
  nameNormalized: string;

  @Column({ default: 0 })
  nominationCount: number;

  @Column({ default: false })
  advances: boolean;

  @OneToMany(() => Nomination, (nomination) => nomination.nominee)
  nominations: Nomination[];

  @OneToMany(() => Finalist, (finalist) => finalist.nominee)
  finalists: Finalist[];

  @OneToMany(() => Vote, (vote) => vote.nominee)
  votes: Vote[];
}

@Entity()
@Index(['participantId', 'categoryId'], { unique: true })
export class Nomination {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  participantId: string;

  @ManyToOne(() => Participant, (participant) => participant.nominations, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'participantId' })
  participant: Participant;

  @Column({ type: 'uuid' })
  categoryId: string;

  @ManyToOne(() => Category, (category) => category.nominations, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'categoryId' })
  category: Category;

  @Column({ type: 'uuid' })
  nomineeId: string;

  @ManyToOne(() => Nominee, (nominee) => nominee.nominations, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'nomineeId' })
  nominee: Nominee;

  @CreateDateColumn()
  createdAt: Date;
}

@Entity()
@Index(['categoryId', 'nomineeId'], { unique: true })
export class Finalist {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  categoryId: string;

  @ManyToOne(() => Category, (category) => category.finalists, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'categoryId' })
  category: Category;

  @Column({ type: 'uuid' })
  nomineeId: string;

  @ManyToOne(() => Nominee, (nominee) => nominee.finalists, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'nomineeId' })
  nominee: Nominee;

  @Column()
  nominationCount: number;

  @Column()
  rank: number;
}

@Entity()
@Index(['participantId', 'categoryId'], { unique: true })
export class Vote {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  participantId: string;

  @ManyToOne(() => Participant, (participant) => participant.votes, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'participantId' })
  participant: Participant;

  @Column({ type: 'uuid' })
  categoryId: string;

  @ManyToOne(() => Category, (category) => category.votes, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'categoryId' })
  category: Category;

  @Column({ type: 'uuid' })
  nomineeId: string;

  @ManyToOne(() => Nominee, (nominee) => nominee.votes, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'nomineeId' })
  nominee: Nominee;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}

export const entities = [
  Participant,
  Admin,
  Session,
  Event,
  Category,
  Nominee,
  Nomination,
  Finalist,
  Vote,
];

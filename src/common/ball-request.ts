import { Request } from 'express';

export type BallRequest = Request & {
  participant: { id: string; aka: string } | null;
  admin: { id: string; username: string } | null;
};

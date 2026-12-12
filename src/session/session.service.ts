import { BadRequestException, Injectable, UnauthorizedException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { compare } from 'bcryptjs';
import { randomBytes } from 'node:crypto';
import { Response } from 'express';
import { LessThan, Repository } from 'typeorm';
import { parseAka } from '../common/aka.js';
import { BallRequest } from '../common/ball-request.js';
import { Admin, Event, Participant, Session } from '../entities.js';
import {
  ADMIN_COOKIE,
  clearCookieOptionsFor,
  cookieOptionsFor,
  PARTICIPANT_COOKIE,
  SESSION_TTL_MS,
} from './session.constants.js';

@Injectable()
export class SessionService {
  constructor(
    @InjectRepository(Session) private readonly sessions: Repository<Session>,
    @InjectRepository(Participant)
    private readonly participants: Repository<Participant>,
    @InjectRepository(Admin) private readonly admins: Repository<Admin>,
    @InjectRepository(Event) private readonly events: Repository<Event>,
  ) {}

  async attach(request: BallRequest, response: Response) {
    const cookies = request.cookies as Record<string, string | undefined> | undefined;
    const [participant, admin] = await Promise.all([
      this.resolveParticipant(cookies?.[PARTICIPANT_COOKIE], request, response),
      this.resolveAdmin(cookies?.[ADMIN_COOKIE], request, response),
    ]);
    request.participant = participant;
    request.admin = admin;
  }

  async enterAka(raw: unknown, request: BallRequest, response: Response) {
    const parsed = parseAka(raw);
    if (!parsed) {
      throw new BadRequestException(
        'El AKA necesita entre 2 y 40 caracteres: letras, números y espacios.',
      );
    }
    let participant = await this.participants.findOne({
      where: { akaNormalized: parsed.normalized },
    });
    if (!participant) {
      try {
        participant = await this.participants.save(
          this.participants.create({
            aka: parsed.display,
            akaNormalized: parsed.normalized,
          }),
        );
      } catch {
        participant = await this.participants.findOne({
          where: { akaNormalized: parsed.normalized },
        });
      }
    }
    if (!participant) {
      throw new BadRequestException('No se pudo registrar el AKA.');
    }
    await this.open(request, response, PARTICIPANT_COOKIE, { participantId: participant.id });
    return { aka: participant.aka };
  }

  async loginAdmin(username: unknown, password: unknown, request: BallRequest, response: Response) {
    const name = typeof username === 'string' ? username.trim() : '';
    const secret = typeof password === 'string' ? password : '';
    const admin = name
      ? await this.admins.findOne({ where: { username: name } })
      : null;
    const matches = admin ? await compare(secret, admin.passwordHash) : false;
    if (!admin || !matches) {
      throw new UnauthorizedException('Usuario o contraseña incorrectos.');
    }
    await this.open(request, response, ADMIN_COOKIE, { adminId: admin.id });
    return { username: admin.username };
  }

  async logout(response: Response, request: BallRequest) {
    const cookies = request.cookies as Record<string, string | undefined> | undefined;
    await Promise.all([
      this.close(request, response, PARTICIPANT_COOKIE, cookies?.[PARTICIPANT_COOKIE]),
      this.close(request, response, ADMIN_COOKIE, cookies?.[ADMIN_COOKIE]),
    ]);
  }

  async logoutAdmin(response: Response, request: BallRequest) {
    const cookies = request.cookies as Record<string, string | undefined> | undefined;
    await this.close(request, response, ADMIN_COOKIE, cookies?.[ADMIN_COOKIE]);
  }

  async me(request: BallRequest) {
    const event = await this.events.findOne({ where: { id: 1 } });
    const phase = event?.phase ?? 'nominations';
    return {
      participant: request.participant,
      admin: request.admin,
      phase,
      open: event?.processOpen !== false && phase !== 'results',
    };
  }

  private async open(
    request: BallRequest,
    response: Response,
    cookieName: string,
    owner: { participantId?: string; adminId?: string },
  ) {
    const token = randomBytes(32).toString('hex');
    await this.sessions.save(
      this.sessions.create({
        token,
        participantId: owner.participantId ?? null,
        adminId: owner.adminId ?? null,
        expiresAt: new Date(Date.now() + SESSION_TTL_MS),
      }),
    );
    response.cookie(cookieName, token, cookieOptionsFor(request));
  }

  private async close(request: BallRequest, response: Response, cookieName: string, token?: string) {
    if (token) await this.sessions.delete({ token });
    response.clearCookie(cookieName, clearCookieOptionsFor(request));
  }

  private async resolveParticipant(token: string | undefined, request: BallRequest, response: Response) {
    const session = await this.liveSession(token);
    if (!session?.participant) {
      if (token) response.clearCookie(PARTICIPANT_COOKIE, clearCookieOptionsFor(request));
      return null;
    }
    return { id: session.participant.id, aka: session.participant.aka };
  }

  private async resolveAdmin(token: string | undefined, request: BallRequest, response: Response) {
    const session = await this.liveSession(token);
    if (!session?.admin) {
      if (token) response.clearCookie(ADMIN_COOKIE, clearCookieOptionsFor(request));
      return null;
    }
    return { id: session.admin.id, username: session.admin.username };
  }

  private async liveSession(token: string | undefined) {
    if (!token) return null;
    const session = await this.sessions.findOne({
      where: { token },
      relations: { participant: true, admin: true },
    });
    if (!session) return null;
    if (session.expiresAt.getTime() <= Date.now()) {
      await this.sessions.delete({ id: session.id });
      return null;
    }
    await this.sessions.delete({ expiresAt: LessThan(new Date()) });
    return session;
  }
}

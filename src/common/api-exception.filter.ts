import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  Logger,
} from '@nestjs/common';
import { Response } from 'express';
import { QueryFailedError } from 'typeorm';

@Catch()
export class ApiExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(ApiExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost) {
    const response = host.switchToHttp().getResponse<Response>();
    if (response.headersSent) return;

    if (exception instanceof HttpException) {
      response.status(exception.getStatus()).json({ error: readable(exception) });
      return;
    }

    if (isDuplicate(exception)) {
      response
        .status(409)
        .json({ error: 'Esa acción se cruzó con otra. Inténtalo otra vez.' });
      return;
    }

    this.logger.error(exception instanceof Error ? exception.stack : exception);
    response.status(500).json({ error: 'Error interno.' });
  }
}

function readable(exception: HttpException) {
  const body = exception.getResponse();
  if (typeof body === 'string') return body;
  if (typeof body === 'object' && body && 'message' in body) {
    const message = (body as { message?: string | string[] }).message;
    if (Array.isArray(message)) return message.join(' ');
    if (typeof message === 'string' && message.length > 0) return message;
  }
  return 'No se pudo completar la acción.';
}

function isDuplicate(exception: unknown) {
  if (!(exception instanceof QueryFailedError)) return false;
  const driverError = exception.driverError as { code?: string };
  return driverError.code === '23505';
}

import {
  ArgumentsHost,
  Catch,
  ConflictException,
  Logger,
} from '@nestjs/common';
import { BaseExceptionFilter } from '@nestjs/core';
import { QueryFailedError } from 'typeorm';

import { isDuplicateKeyError } from '../database-errors.js';

/**
 * Safety net for database errors a service didn't handle itself. A unique-key violation becomes a
 * generic 409 instead of a 500 (services should catch their own and give a specific message, as
 * DaysService.create does). Every other database error stays a 500, and its SQL is logged, never
 * sent to the client.
 */
@Catch(QueryFailedError)
export class QueryFailedFilter extends BaseExceptionFilter {
  private readonly logger = new Logger(QueryFailedFilter.name);

  catch(error: QueryFailedError, host: ArgumentsHost) {
    if (isDuplicateKeyError(error)) {
      return super.catch(new ConflictException('This already exists.'), host);
    }
    this.logger.error(error.message, error.stack);
    return super.catch(error, host);
  }
}

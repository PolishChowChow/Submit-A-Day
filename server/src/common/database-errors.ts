import { QueryFailedError } from 'typeorm';

/** MySQL rejected a write because it would break a unique index (`ER_DUP_ENTRY`). */
export function isDuplicateKeyError(error: unknown): boolean {
  return (
    error instanceof QueryFailedError &&
    (error.driverError as { code?: string } | undefined)?.code ===
      'ER_DUP_ENTRY'
  );
}

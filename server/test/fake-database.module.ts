import { Global, Module } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { setImmediate as nextTurn } from 'node:timers/promises';
import { DataSource, getMetadataArgsStorage, QueryFailedError } from 'typeorm';

/**
 * In-memory stand-in for MySQL so the e2e tests run the real HTTP stack (guard, pipes, CORS,
 * middleware, controllers, services) without a database. It implements only the repository
 * methods the services call, with plain equality `where` and top-level `order`.
 * Unique keys declared on the entity (`@Unique`, `unique: true`) are enforced like MySQL does,
 * with the same `ER_DUP_ENTRY` error. It does NOT check foreign keys, column types, cascades or
 * SQL: test those against MySQL.
 */
type Row = Record<string, any>;

const matches = (row: Row, where: Row = {}) =>
  Object.entries(where).every(([key, value]) => row[key] === value);

function compare(a: unknown, b: unknown): number {
  if (a instanceof Date && b instanceof Date) return a.getTime() - b.getTime();
  return String(a).localeCompare(String(b));
}

/** The unique keys TypeORM would create for this entity, as lists of property names. */
function uniqueKeys(entity: unknown): string[][] {
  const storage = getMetadataArgsStorage();
  const fromUnique = storage.uniques
    .filter(
      (unique) => unique.target === entity && Array.isArray(unique.columns),
    )
    .map((unique) => unique.columns as string[]);
  const fromColumns = storage.columns
    .filter((column) => column.target === entity && column.options.unique)
    .map((column) => [column.propertyName]);
  return [...fromUnique, ...fromColumns];
}

/**
 * Every call waits one event-loop turn, like a real round trip to MySQL. Without it, concurrent
 * requests never interleave and race conditions can't show up in tests.
 */
class FakeRepository {
  readonly rows: Row[] = [];

  constructor(private readonly uniques: string[][] = []) {}

  create(input: Row) {
    return { ...input };
  }

  /** Like TypeORM: an array saves each item; an entity with a known id is an UPDATE. */
  async save(entity: Row | Row[]): Promise<any> {
    if (Array.isArray(entity)) {
      const saved = [];
      for (const item of entity) saved.push(await this.save(item));
      return saved;
    }
    await nextTurn();
    const existing = entity.id
      ? this.rows.find((row) => row.id === entity.id)
      : undefined;
    for (const key of this.uniques) {
      const clash = this.rows.some(
        (row) =>
          row !== existing &&
          key.every((column) => row[column] === entity[column]),
      );
      if (clash) {
        // Same shape as mysql2's error: an Error carrying the MySQL error code.
        const driverError = Object.assign(
          new Error(`Duplicate entry for key (${key.join(', ')})`),
          { code: 'ER_DUP_ENTRY' },
        );
        throw new QueryFailedError('INSERT (fake)', [], driverError);
      }
    }
    if (existing) {
      Object.assign(existing, entity);
      return existing;
    }
    entity.id ??= randomUUID();
    // +rows.length keeps creation order stable even within the same millisecond.
    entity.createdAt ??= new Date(Date.now() + this.rows.length);
    for (const child of Array.isArray(entity.tasks) ? entity.tasks : []) {
      child.id ??= randomUUID();
      child.dayId = entity.id;
    }
    this.rows.push(entity);
    return entity;
  }

  async delete(where: Row) {
    await nextTurn();
    const keep = this.rows.filter((row) => !matches(row, where));
    const affected = this.rows.length - keep.length;
    this.rows.splice(0, this.rows.length, ...keep);
    return { affected, raw: [] };
  }

  async findOneBy(where: Row) {
    await nextTurn();
    return this.rows.find((row) => matches(row, where)) ?? null;
  }

  async findOne(options: { where: Row }) {
    return this.findOneBy(options.where);
  }

  async existsBy(where: Row) {
    await nextTurn();
    return this.rows.some((row) => matches(row, where));
  }

  async countBy(where: Row) {
    await nextTurn();
    return this.rows.filter((row) => matches(row, where)).length;
  }

  async find(
    options: { where?: Row; order?: Record<string, 'ASC' | 'DESC'> } = {},
  ) {
    await nextTurn();
    const result = this.rows.filter((row) => matches(row, options.where));
    const order = Object.entries(options.order ?? {});
    return result.sort((a, b) => {
      for (const [key, direction] of order) {
        const diff = compare(a[key], b[key]);
        if (diff !== 0) return direction === 'DESC' ? -diff : diff;
      }
      return 0;
    });
  }
}

export class FakeDataSource {
  readonly options = { type: 'mysql' };
  readonly entityMetadatas = [];
  private readonly repositories = new Map<unknown, FakeRepository>();
  healthy = true;

  getRepository(entity: unknown) {
    if (!this.repositories.has(entity))
      this.repositories.set(entity, new FakeRepository(uniqueKeys(entity)));
    return this.repositories.get(entity)!;
  }

  /** Runs the callback with a manager over the same repositories. Nothing is rolled back. */
  async transaction<T>(
    run: (manager: {
      getRepository: (entity: unknown) => FakeRepository;
    }) => Promise<T>,
  ): Promise<T> {
    return run({ getRepository: (entity) => this.getRepository(entity) });
  }

  async query(_sql: string) {
    if (!this.healthy) throw new Error('connection lost');
    return [{ 1: 1 }];
  }
}

export const fakeDataSource = new FakeDataSource();

@Global()
@Module({
  providers: [{ provide: DataSource, useValue: fakeDataSource }],
  exports: [DataSource],
})
export class FakeDatabaseModule {}

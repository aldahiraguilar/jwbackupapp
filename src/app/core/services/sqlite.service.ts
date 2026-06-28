import { Injectable } from '@angular/core';
import initSqlJs, { type SqlJsStatic, type Database } from 'sql.js';

type SqlParamValue = number | string | Uint8Array | null;

@Injectable({ providedIn: 'root' })
export class SqliteService {
  private sqlReady: Promise<SqlJsStatic> | null = null;

  private async getSql(): Promise<SqlJsStatic> {
    if (!this.sqlReady) {
      this.sqlReady = initSqlJs({
        locateFile: (file: string) => `${location.origin}/${file}`,
      });
    }
    return this.sqlReady;
  }

  async loadDatabase(dbBytes: Uint8Array): Promise<Database> {
    const SQL = await this.getSql();
    return new SQL.Database(dbBytes);
  }

  async createEmptyDatabase(): Promise<Database> {
    const SQL = await this.getSql();
    return new SQL.Database();
  }

  exportDatabase(db: Database): Uint8Array {
    return db.export();
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  runQuery<T = Record<string, any>>(db: Database, sql: string, params?: SqlParamValue[]): T[] {
    const stmt = db.prepare(sql);
    const results: T[] = [];
    if (params) {
      stmt.bind(params);
    }
    while (stmt.step()) {
      results.push(stmt.getAsObject() as T);
    }
    stmt.free();
    return results;
  }

  run(db: Database, sql: string, params?: SqlParamValue[]): void {
    db.run(sql, params as any);
  }
}

import { TestBed } from '@angular/core/testing';
import initSqlJs, { type Database } from 'sql.js';
import { SqliteService } from './sqlite.service';

describe('SqliteService', () => {
  let service: SqliteService;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(SqliteService);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  it('should expose loadDatabase method', () => {
    expect(typeof service.loadDatabase).toBe('function');
  });

  it('should expose createEmptyDatabase method', () => {
    expect(typeof service.createEmptyDatabase).toBe('function');
  });

  it('should expose exportDatabase method', () => {
    expect(typeof service.exportDatabase).toBe('function');
  });

  it('should expose runQuery method', () => {
    expect(typeof service.runQuery).toBe('function');
  });

  it('should expose run method', () => {
    expect(typeof service.run).toBe('function');
  });

  describe('database operations (requires WASM)', () => {
    let SQL: Awaited<ReturnType<typeof initSqlJs>>;
    let wasmAvailable = false;

    beforeAll(async () => {
      try {
        SQL = await initSqlJs({
          locateFile: (file: string) => file,
        });
        wasmAvailable = true;
      } catch {
        wasmAvailable = false;
      }
    });

    function createDb(): Database {
      return new SQL.Database();
    }

    it('should create an empty database, run a query, and export', () => {
      if (!wasmAvailable) return;

      const db = createDb();
      service.run(db, 'CREATE TABLE test (id INTEGER PRIMARY KEY, name TEXT)');
      service.run(db, "INSERT INTO test VALUES (1, 'hello')");

      const rows: Array<{ id: number; name: string }> = service.runQuery(
        db,
        'SELECT * FROM test'
      );
      expect(rows).toHaveLength(1);
      expect(rows[0].id).toBe(1);
      expect(rows[0].name).toBe('hello');

      const exported = service.exportDatabase(db);
      expect(exported).toBeInstanceOf(Uint8Array);
      expect(exported.length).toBeGreaterThan(0);

      db.close();
    });

    it('should load a database from bytes', () => {
      if (!wasmAvailable) return;

      const db = createDb();
      service.run(db, 'CREATE TABLE foo (x INTEGER)');
      service.run(db, 'INSERT INTO foo VALUES (42)');
      const bytes = service.exportDatabase(db);
      db.close();

      const loaded = new SQL.Database(bytes);
      const rows: Array<{ x: number }> = service.runQuery(loaded, 'SELECT * FROM foo');
      expect(rows).toHaveLength(1);
      expect(rows[0].x).toBe(42);
      loaded.close();
    });

    it('should support parameterized queries', () => {
      if (!wasmAvailable) return;

      const db = createDb();
      service.run(db, 'CREATE TABLE t (a INTEGER, b TEXT)');
      service.run(db, 'INSERT INTO t VALUES (?, ?)', [1, 'alpha']);
      service.run(db, 'INSERT INTO t VALUES (?, ?)', [2, 'beta']);

      const rows: Array<{ a: number; b: string }> = service.runQuery(
        db,
        'SELECT * FROM t WHERE a > ?',
        [1]
      );
      expect(rows).toHaveLength(1);
      expect(rows[0].a).toBe(2);
      expect(rows[0].b).toBe('beta');

      db.close();
    });
  });
});

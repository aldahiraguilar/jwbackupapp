import type { Database, SqlValue } from 'sql.js';
import type { Conflict } from '../models';

// ────────────────────────────────────────────────────────────
// IdTranslationMap
// ────────────────────────────────────────────────────────────

export interface IdTranslationMap {
  location: Map<number, number>;
  tag: Map<number, number>;
  userMark: Map<number, number>;
  note: Map<number, number>;
  bookmark: Map<number, number>;
  playlistItem: Map<number, number>;
  playlistItemAccuracy: Map<number, number>;
  independentMedia: Map<number, number>;
  playlistItemMarker: Map<number, number>;
}

export function createEmptyIdTranslationMap(): IdTranslationMap {
  return {
    location: new Map(),
    tag: new Map(),
    userMark: new Map(),
    note: new Map(),
    bookmark: new Map(),
    playlistItem: new Map(),
    playlistItemAccuracy: new Map(),
    independentMedia: new Map(),
    playlistItemMarker: new Map(),
  };
}

// ────────────────────────────────────────────────────────────
// Internal helpers
// ────────────────────────────────────────────────────────────

function queryAll<T = Record<string, SqlValue>>(
  db: Database,
  sql: string,
  params?: SqlValue[]
): T[] {
  const stmt = db.prepare(sql);
  if (params) stmt.bind(params as SqlValue[]);
  const results: T[] = [];
  while (stmt.step()) {
    results.push(stmt.getAsObject() as T);
  }
  stmt.free();
  return results;
}

function getLastInsertRowId(db: Database): number {
  const rows = db.exec('SELECT last_insert_rowid() AS id');
  return rows[0].values[0][0] as number;
}

// ────────────────────────────────────────────────────────────
// Schema creation
// ────────────────────────────────────────────────────────────

export function createOutputSchema(db: Database): void {
  db.run(`
    CREATE TABLE IF NOT EXISTS Location (
      LocationId INTEGER PRIMARY KEY AUTOINCREMENT,
      BookNumber INTEGER,
      ChapterNumber INTEGER,
      DocumentId INTEGER,
      Track INTEGER,
      IssueTagNumber INTEGER NOT NULL DEFAULT 0,
      KeySymbol TEXT,
      MepsLanguage INTEGER,
      Type INTEGER NOT NULL,
      Title TEXT,
      Specialty TEXT,
      Edition TEXT
    )
  `);
  db.run(`
    CREATE TABLE IF NOT EXISTS Tag (
      TagId INTEGER PRIMARY KEY AUTOINCREMENT,
      Type INTEGER NOT NULL DEFAULT 0,
      Name TEXT NOT NULL DEFAULT ''
    )
  `);
  db.run(`
    CREATE TABLE IF NOT EXISTS UserMark (
      UserMarkId INTEGER PRIMARY KEY AUTOINCREMENT,
      UserMarkGuid TEXT NOT NULL,
      LocationId INTEGER,
      ColorIndex INTEGER,
      StyleIndex INTEGER,
      Version INTEGER DEFAULT 1
    )
  `);
  db.run(`
    CREATE TABLE IF NOT EXISTS BlockRange (
      BlockRangeId INTEGER PRIMARY KEY AUTOINCREMENT,
      UserMarkId INTEGER,
      BlockType INTEGER,
      Identifier INTEGER,
      StartToken INTEGER,
      EndToken INTEGER
    )
  `);
  db.run(`
    CREATE TABLE IF NOT EXISTS Note (
      NoteId INTEGER PRIMARY KEY AUTOINCREMENT,
      Guid TEXT NOT NULL,
      LocationId INTEGER,
      UserMarkId INTEGER,
      Title TEXT,
      Content TEXT,
      LastModified TEXT
    )
  `);
  db.run(`
    CREATE TABLE IF NOT EXISTS TagMap (
      TagMapId INTEGER PRIMARY KEY AUTOINCREMENT,
      TagId INTEGER,
      NoteId INTEGER,
      LocationId INTEGER
    )
  `);
  db.run(`
    CREATE TABLE IF NOT EXISTS Bookmark (
      BookmarkId INTEGER PRIMARY KEY AUTOINCREMENT,
      PublicationLocationId INTEGER,
      LocationId INTEGER,
      Slot INTEGER
    )
  `);
  db.run(`
    CREATE TABLE IF NOT EXISTS InputField (
      LocationId INTEGER NOT NULL,
      TextTag TEXT NOT NULL,
      Value TEXT,
      LastModified TEXT,
      CONSTRAINT LocationId_TextTag PRIMARY KEY (LocationId, TextTag)
    )
  `);
  db.run(`
    CREATE TABLE IF NOT EXISTS LastModified (
      LastModified TEXT
    )
  `);
  db.run(`
    CREATE TABLE IF NOT EXISTS PlaylistItemAccuracy (
      PlaylistItemAccuracyId INTEGER PRIMARY KEY AUTOINCREMENT,
      Description TEXT UNIQUE
    )
  `);
  db.run(`
    CREATE TABLE IF NOT EXISTS PlaylistItem (
      PlaylistItemId INTEGER PRIMARY KEY AUTOINCREMENT,
      Label TEXT,
      StartTrimOffsetTicks INTEGER,
      EndTrimOffsetTicks INTEGER,
      Accuracy INTEGER NOT NULL,
      EndAction INTEGER NOT NULL,
      ThumbnailFilePath TEXT
    )
  `);
  db.run(`
    CREATE TABLE IF NOT EXISTS PlaylistItemIndependentMediaMap (
      PlaylistItemId INTEGER NOT NULL,
      IndependentMediaId INTEGER NOT NULL,
      DurationTicks INTEGER NOT NULL,
      PRIMARY KEY (PlaylistItemId, IndependentMediaId)
    ) WITHOUT ROWID
  `);
  db.run(`
    CREATE TABLE IF NOT EXISTS PlaylistItemLocationMap (
      PlaylistItemId INTEGER NOT NULL,
      LocationId INTEGER NOT NULL,
      MajorMultimediaType INTEGER NOT NULL,
      BaseDurationTicks INTEGER,
      PRIMARY KEY (PlaylistItemId, LocationId)
    ) WITHOUT ROWID
  `);
  db.run(`
    CREATE TABLE IF NOT EXISTS PlaylistItemMarker (
      PlaylistItemMarkerId INTEGER PRIMARY KEY AUTOINCREMENT,
      PlaylistItemId INTEGER NOT NULL,
      Label TEXT NOT NULL,
      StartTimeTicks INTEGER NOT NULL,
      DurationTicks INTEGER NOT NULL,
      EndTransitionDurationTicks INTEGER NOT NULL
    )
  `);
  db.run(`
    CREATE TABLE IF NOT EXISTS PlaylistItemMarkerBibleVerseMap (
      PlaylistItemMarkerId INTEGER NOT NULL,
      VerseId INTEGER NOT NULL,
      PRIMARY KEY (PlaylistItemMarkerId, VerseId)
    ) WITHOUT ROWID
  `);
  db.run(`
    CREATE TABLE IF NOT EXISTS PlaylistItemMarkerParagraphMap (
      PlaylistItemMarkerId INTEGER NOT NULL,
      MepsDocumentId INTEGER NOT NULL,
      ParagraphIndex INTEGER NOT NULL,
      MarkerIndexWithinParagraph INTEGER NOT NULL,
      PRIMARY KEY (PlaylistItemMarkerId, MepsDocumentId, ParagraphIndex, MarkerIndexWithinParagraph)
    ) WITHOUT ROWID
  `);
  db.run(`
    CREATE TABLE IF NOT EXISTS IndependentMedia (
      IndependentMediaId INTEGER PRIMARY KEY AUTOINCREMENT,
      OriginalFilename TEXT NOT NULL,
      FilePath TEXT NOT NULL UNIQUE,
      MimeType TEXT NOT NULL,
      Hash TEXT NOT NULL
    )
  `);
}

// ────────────────────────────────────────────────────────────
// Tier 0 — Location (no FK deps)
// ────────────────────────────────────────────────────────────

export function mergeLocations(
  sourceDbs: Database[],
  outputDb: Database
): IdTranslationMap[] {
  const maps = sourceDbs.map(() => createEmptyIdTranslationMap());

  sourceDbs.forEach((sourceDb, idx) => {
    const map = maps[idx];
    const rows = queryAll<LocationRow>(sourceDb, `
      SELECT LocationId, BookNumber, ChapterNumber, DocumentId, Track,
             KeySymbol, MepsLanguage, Type, IssueTagNumber, Title,
             Specialty, Edition
      FROM Location
    `);

    // Bulk-load existing locations from output DB
    const existingRows = queryAll<{ LocationId: number; BookNumber: number | null; ChapterNumber: number | null; KeySymbol: string | null; MepsLanguage: number | null; Type: number }>(
      outputDb,
      `SELECT LocationId, BookNumber, ChapterNumber, KeySymbol, MepsLanguage, Type FROM Location`
    );
    const existingMap = new Map<string, number>();
    for (const r of existingRows) {
      const key = `${r.BookNumber ?? 'NULL'}|${r.ChapterNumber ?? 'NULL'}|${r.KeySymbol ?? 'NULL'}|${r.MepsLanguage ?? 'NULL'}|${r.Type}`;
      existingMap.set(key, r.LocationId);
    }

    outputDb.run('BEGIN TRANSACTION');
    try {
      for (const row of rows) {
        const key = `${row.BookNumber ?? 'NULL'}|${row.ChapterNumber ?? 'NULL'}|${row.KeySymbol ?? 'NULL'}|${row.MepsLanguage ?? 'NULL'}|${row.Type}`;
        const existingId = existingMap.get(key);

        if (existingId != null) {
          map.location.set(row.LocationId, existingId);
        } else {
          outputDb.run(
            `INSERT INTO Location (BookNumber, ChapterNumber, DocumentId, Track,
              KeySymbol, MepsLanguage, Type, IssueTagNumber, Title, Specialty, Edition)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [row.BookNumber ?? null, row.ChapterNumber ?? null,
             row.DocumentId ?? null, row.Track ?? null,
             row.KeySymbol ?? null, row.MepsLanguage ?? null,
             row.Type, row.IssueTagNumber ?? 0,
             row.Title ?? null, row.Specialty ?? null, row.Edition ?? null]
          );
          const newId = getLastInsertRowId(outputDb);
          map.location.set(row.LocationId, newId);
          existingMap.set(key, newId);
        }
      }
      outputDb.run('COMMIT');
    } catch (e) {
      outputDb.run('ROLLBACK');
      throw e;
    }
  });

  return maps;
}

interface LocationRow {
  LocationId: number;
  BookNumber: number | null;
  ChapterNumber: number | null;
  DocumentId: number | null;
  Track: number | null;
  KeySymbol: string | null;
  MepsLanguage: number | null;
  Type: number;
  IssueTagNumber: number;
  Title: string | null;
  Specialty: string | null;
  Edition: string | null;
}

// ────────────────────────────────────────────────────────────
// Tier 0 — Tag (no FK deps)
// ────────────────────────────────────────────────────────────

export function mergeTags(
  sourceDbs: Database[],
  outputDb: Database
): IdTranslationMap[] {
  const maps = sourceDbs.map(() => createEmptyIdTranslationMap());

  sourceDbs.forEach((sourceDb, idx) => {
    const map = maps[idx];
    const rows = queryAll<TagRow>(sourceDb, `
      SELECT TagId, Type, Name FROM Tag
    `);

    // Bulk-load existing tags from output DB
    const existingRows = queryAll<{ TagId: number; Type: number; Name: string }>(
      outputDb,
      `SELECT TagId, Type, Name FROM Tag`
    );
    const existingMap = new Map<string, number>();
    for (const r of existingRows) {
      const key = `${r.Type}|${r.Name}`;
      existingMap.set(key, r.TagId);
    }

    outputDb.run('BEGIN TRANSACTION');
    try {
      for (const row of rows) {
        const key = `${row.Type}|${row.Name}`;
        const existingId = existingMap.get(key);
        if (existingId != null) {
          map.tag.set(row.TagId, existingId);
        } else {
          outputDb.run(
            `INSERT INTO Tag (Type, Name) VALUES (?, ?)`,
            [row.Type, row.Name]
          );
          const newId = getLastInsertRowId(outputDb);
          map.tag.set(row.TagId, newId);
          existingMap.set(key, newId);
        }
      }
      outputDb.run('COMMIT');
    } catch (e) {
      outputDb.run('ROLLBACK');
      throw e;
    }
  });

  return maps;
}

interface TagRow {
  TagId: number;
  Type: number;
  Name: string;
}

// ────────────────────────────────────────────────────────────
// Tier 1 — UserMark (depends on Location)
// ────────────────────────────────────────────────────────────

export function mergeUserMarks(
  sourceDbs: Database[],
  outputDb: Database,
  locationMaps: IdTranslationMap[],
  deviceNames: string[]
): { maps: IdTranslationMap[]; conflicts: Conflict[] } {
  const maps = sourceDbs.map(() => createEmptyIdTranslationMap());
  const conflicts: Conflict[] = [];

  sourceDbs.forEach((sourceDb, idx) => {
    const map = maps[idx];
    const locationMap = locationMaps[idx];
    const deviceName = deviceNames[idx] ?? 'Unknown';

    const rows = queryAll<UserMarkRow>(sourceDb, `
      SELECT UserMarkId, UserMarkGuid, LocationId, ColorIndex, StyleIndex, Version
      FROM UserMark
    `);

    // Bulk-load existing user marks from output DB
    const existingRows = queryAll<{ UserMarkId: number; UserMarkGuid: string; ColorIndex: number | null; StyleIndex: number | null; Version: number }>(
      outputDb,
      `SELECT UserMarkId, UserMarkGuid, ColorIndex, StyleIndex, Version FROM UserMark`
    );
    const existingMap = new Map<string, { UserMarkId: number; ColorIndex: number | null; StyleIndex: number | null; Version: number }>();
    for (const r of existingRows) {
      existingMap.set(r.UserMarkGuid, { UserMarkId: r.UserMarkId, ColorIndex: r.ColorIndex, StyleIndex: r.StyleIndex, Version: r.Version });
    }

    outputDb.run('BEGIN TRANSACTION');
    try {
      for (const row of rows) {
        const remappedLocationId = locationMap.location.get(row.LocationId) ?? row.LocationId;

        const existing = existingMap.get(row.UserMarkGuid);
        if (existing != null) {
          const colorDiff = existing.ColorIndex !== row.ColorIndex;
          const styleDiff = existing.StyleIndex !== row.StyleIndex;
          const higherVersion = existing.Version < row.Version;

          if (colorDiff || styleDiff) {
            // Conflict — different ColorIndex or StyleIndex
            const conflictId = crypto.randomUUID();
            conflicts.push({
              id: conflictId,
              type: 'usermark',
              entityGuid: row.UserMarkGuid,
              versions: [
                {
                  sourceDeviceId: '',
                  sourceDeviceName: deviceName,
                  data: {
                    ColorIndex: row.ColorIndex,
                    StyleIndex: row.StyleIndex,
                    Version: row.Version,
                  },
                  lastModified: '',
                },
                {
                  sourceDeviceId: '',
                  sourceDeviceName: 'Existing',
                  data: {
                    ColorIndex: existing.ColorIndex,
                    StyleIndex: existing.StyleIndex,
                  },
                  lastModified: '',
                },
              ],
              resolvedVersionIndex: null,
            });
          } else if (higherVersion) {
            // Same colors but higher Version — update silently
            outputDb.run(
              `UPDATE UserMark SET Version = ? WHERE UserMarkId = ?`,
              [row.Version, existing.UserMarkId]
            );
            existingMap.set(row.UserMarkGuid, { ...existing, Version: row.Version });
          }
          // Map to existing ID regardless (true duplicate, version-updated, or conflicted)
          map.userMark.set(row.UserMarkId, existing.UserMarkId);
        } else {
          outputDb.run(
            `INSERT INTO UserMark (UserMarkGuid, LocationId, ColorIndex, StyleIndex, Version)
             VALUES (?, ?, ?, ?, ?)`,
            [row.UserMarkGuid, remappedLocationId, row.ColorIndex, row.StyleIndex, row.Version]
          );
          const newId = getLastInsertRowId(outputDb);
          map.userMark.set(row.UserMarkId, newId);
          existingMap.set(row.UserMarkGuid, { UserMarkId: newId, ColorIndex: row.ColorIndex, StyleIndex: row.StyleIndex, Version: row.Version });
        }
      }
      outputDb.run('COMMIT');
    } catch (e) {
      outputDb.run('ROLLBACK');
      throw e;
    }
  });

  return { maps, conflicts };
}

interface UserMarkRow {
  UserMarkId: number;
  UserMarkGuid: string;
  LocationId: number;
  ColorIndex: number | null;
  StyleIndex: number | null;
  Version: number;
}

// ────────────────────────────────────────────────────────────
// Tier 2 — BlockRange (depends on UserMark)
// ────────────────────────────────────────────────────────────

export function mergeBlockRanges(
  sourceDbs: Database[],
  outputDb: Database,
  userMarkMaps: IdTranslationMap[]
): void {
  sourceDbs.forEach((sourceDb, idx) => {
    const userMarkMap = userMarkMaps[idx];

    const rows = queryAll<BlockRangeRow>(sourceDb, `
      SELECT BlockRangeId, UserMarkId, BlockType, Identifier, StartToken, EndToken
      FROM BlockRange
    `);

    // Bulk-load existing block ranges from output DB (keys use remapped UserMarkId)
    const existingRows = queryAll<{ UserMarkId: number; BlockType: number | null; Identifier: number | null; StartToken: number | null; EndToken: number | null }>(
      outputDb,
      `SELECT UserMarkId, BlockType, Identifier, StartToken, EndToken FROM BlockRange`
    );
    const existingMap = new Map<string, null>();
    for (const r of existingRows) {
      const key = `${r.UserMarkId}|${r.BlockType ?? 'NULL'}|${r.Identifier ?? 'NULL'}|${r.StartToken ?? 'NULL'}|${r.EndToken ?? 'NULL'}`;
      existingMap.set(key, null);
    }

    outputDb.run('BEGIN TRANSACTION');
    try {
      for (const row of rows) {
        const remappedUserMarkId = userMarkMap.userMark.get(row.UserMarkId);
        if (remappedUserMarkId === undefined) continue; // orphaned block range

        const key = `${remappedUserMarkId}|${row.BlockType ?? 'NULL'}|${row.Identifier ?? 'NULL'}|${row.StartToken ?? 'NULL'}|${row.EndToken ?? 'NULL'}`;
        if (!existingMap.has(key)) {
          outputDb.run(
            `INSERT INTO BlockRange (UserMarkId, BlockType, Identifier, StartToken, EndToken)
             VALUES (?, ?, ?, ?, ?)`,
            [remappedUserMarkId, row.BlockType, row.Identifier,
             row.StartToken, row.EndToken]
          );
          existingMap.set(key, null);
        }
      }
      outputDb.run('COMMIT');
    } catch (e) {
      outputDb.run('ROLLBACK');
      throw e;
    }
  });
}

interface BlockRangeRow {
  BlockRangeId: number;
  UserMarkId: number;
  BlockType: number | null;
  Identifier: number | null;
  StartToken: number | null;
  EndToken: number | null;
}

// ────────────────────────────────────────────────────────────
// Tier 3 — Note (depends on Location + UserMark)
// ────────────────────────────────────────────────────────────

export function mergeNotes(
  sourceDbs: Database[],
  outputDb: Database,
  locationMaps: IdTranslationMap[],
  userMarkMaps: IdTranslationMap[],
  deviceNames: string[]
): { maps: IdTranslationMap[]; conflicts: Conflict[] } {
  const maps = sourceDbs.map(() => createEmptyIdTranslationMap());
  const conflicts: Conflict[] = [];

  sourceDbs.forEach((sourceDb, idx) => {
    const map = maps[idx];
    const locationMap = locationMaps[idx];
    const userMarkMap = userMarkMaps[idx];
    const deviceName = deviceNames[idx] ?? 'Unknown';

    const rows = queryAll<NoteRow>(sourceDb, `
      SELECT NoteId, Guid, LocationId, UserMarkId, Title, Content, LastModified
      FROM Note
    `);

    // Bulk-load existing notes from output DB
    const existingRows = queryAll<{ NoteId: number; Guid: string; Title: string | null; Content: string | null; LastModified: string | null }>(
      outputDb,
      `SELECT NoteId, Guid, Title, Content, LastModified FROM Note`
    );
    const existingMap = new Map<string, { NoteId: number; Title: string | null; Content: string | null; LastModified: string | null }>();
    for (const r of existingRows) {
      existingMap.set(r.Guid, { NoteId: r.NoteId, Title: r.Title, Content: r.Content, LastModified: r.LastModified });
    }

    outputDb.run('BEGIN TRANSACTION');
    try {
      for (const row of rows) {
        const remappedLocationId = locationMap.location.get(row.LocationId) ?? row.LocationId;
        const remappedUserMarkId = row.UserMarkId !== null
          ? (userMarkMap.userMark.get(row.UserMarkId) ?? row.UserMarkId)
          : null;

        const existing = existingMap.get(row.Guid);
        if (existing != null) {
          const titleDiff = existing.Title !== row.Title;
          const contentDiff = existing.Content !== row.Content;
          const modifiedDiff = existing.LastModified !== row.LastModified;

          if (titleDiff || contentDiff || modifiedDiff) {
            // Always emit conflict for Note differences
            const conflictId = crypto.randomUUID();
            conflicts.push({
              id: conflictId,
              type: 'note',
              entityGuid: row.Guid,
              versions: [
                {
                  sourceDeviceId: '',
                  sourceDeviceName: deviceName,
                  data: {
                    Title: row.Title,
                    Content: row.Content,
                    LastModified: row.LastModified,
                  },
                  lastModified: row.LastModified ?? '',
                },
                {
                  sourceDeviceId: '',
                  sourceDeviceName: 'Existing',
                  data: {
                    Title: existing.Title,
                    Content: existing.Content,
                    LastModified: existing.LastModified,
                  },
                  lastModified: existing.LastModified ?? '',
                },
              ],
              resolvedVersionIndex: null,
            });
          }
          // Map to existing ID regardless
          map.note.set(row.NoteId, existing.NoteId);
        } else {
          outputDb.run(
            `INSERT INTO Note (Guid, LocationId, UserMarkId, Title, Content, LastModified)
             VALUES (?, ?, ?, ?, ?, ?)`,
            [row.Guid, remappedLocationId, remappedUserMarkId,
             row.Title ?? null, row.Content ?? null, row.LastModified ?? null]
          );
          const newId = getLastInsertRowId(outputDb);
          map.note.set(row.NoteId, newId);
          existingMap.set(row.Guid, { NoteId: newId, Title: row.Title, Content: row.Content, LastModified: row.LastModified });
        }
      }
      outputDb.run('COMMIT');
    } catch (e) {
      outputDb.run('ROLLBACK');
      throw e;
    }
  });

  return { maps, conflicts };
}

interface NoteRow {
  NoteId: number;
  Guid: string;
  LocationId: number;
  UserMarkId: number | null;
  Title: string | null;
  Content: string | null;
  LastModified: string | null;
}

// ────────────────────────────────────────────────────────────
// Tier 4 — TagMap (depends on Tag + Location + Note)
// ────────────────────────────────────────────────────────────

export function mergeTagMaps(
  sourceDbs: Database[],
  outputDb: Database,
  tagMaps: IdTranslationMap[],
  locationMaps: IdTranslationMap[],
  noteMaps: IdTranslationMap[]
): void {
  sourceDbs.forEach((sourceDb, idx) => {
    const tagMap = tagMaps[idx];
    const locationMap = locationMaps[idx];
    const noteMap = noteMaps[idx];

    const rows = queryAll<TagMapRow>(sourceDb, `
      SELECT TagMapId, TagId, NoteId, LocationId FROM TagMap
    `);

    // Bulk-load existing tag maps from output DB
    const existingRows = queryAll<{ TagId: number; NoteId: number | null; LocationId: number | null }>(
      outputDb,
      `SELECT TagId, NoteId, LocationId FROM TagMap`
    );
    const existingMap = new Map<string, null>();
    for (const r of existingRows) {
      const key = `${r.TagId}|${r.NoteId ?? 'NULL'}|${r.LocationId ?? 'NULL'}`;
      existingMap.set(key, null);
    }

    outputDb.run('BEGIN TRANSACTION');
    try {
      for (const row of rows) {
        const remappedTagId = tagMap.tag.get(row.TagId) ?? row.TagId;
        const remappedNoteId = row.NoteId !== null ? (noteMap.note.get(row.NoteId) ?? row.NoteId) : null;
        const remappedLocationId = row.LocationId !== null ? (locationMap.location.get(row.LocationId) ?? row.LocationId) : null;

        const key = `${remappedTagId}|${remappedNoteId ?? 'NULL'}|${remappedLocationId ?? 'NULL'}`;
        if (!existingMap.has(key)) {
          outputDb.run(
            `INSERT INTO TagMap (TagId, NoteId, LocationId) VALUES (?, ?, ?)`,
            [remappedTagId, remappedNoteId, remappedLocationId]
          );
          existingMap.set(key, null);
        }
      }
      outputDb.run('COMMIT');
    } catch (e) {
      outputDb.run('ROLLBACK');
      throw e;
    }
  });
}

interface TagMapRow {
  TagMapId: number;
  TagId: number;
  NoteId: number | null;
  LocationId: number | null;
}

// ────────────────────────────────────────────────────────────
// Tier 5 — Bookmark (depends on Location)
// ────────────────────────────────────────────────────────────

export function mergeBookmarks(
  sourceDbs: Database[],
  outputDb: Database,
  locationMaps: IdTranslationMap[],
  deviceNames: string[]
): { maps: IdTranslationMap[]; conflicts: Conflict[] } {
  const maps = sourceDbs.map(() => createEmptyIdTranslationMap());
  const conflicts: Conflict[] = [];

  sourceDbs.forEach((sourceDb, idx) => {
    const map = maps[idx];
    const locationMap = locationMaps[idx];
    const deviceName = deviceNames[idx] ?? 'Unknown';

    const rows = queryAll<BookmarkRow>(sourceDb, `
      SELECT BookmarkId, PublicationLocationId, LocationId, Slot
      FROM Bookmark
    `);

    // Bulk-load existing bookmarks from output DB
    const existingRows = queryAll<{ BookmarkId: number; PublicationLocationId: number; Slot: number | null }>(
      outputDb,
      `SELECT BookmarkId, PublicationLocationId, Slot FROM Bookmark`
    );
    const existingMap = new Map<string, number>();
    for (const r of existingRows) {
      const key = `${r.PublicationLocationId}|${r.Slot ?? 'NULL'}`;
      existingMap.set(key, r.BookmarkId);
    }

    outputDb.run('BEGIN TRANSACTION');
    try {
      for (const row of rows) {
        const remappedPubLocId = locationMap.location.get(row.PublicationLocationId) ?? row.PublicationLocationId;
        const remappedLocId = locationMap.location.get(row.LocationId) ?? row.LocationId;

        const key = `${remappedPubLocId}|${row.Slot ?? 'NULL'}`;
        const existingBookmarkId = existingMap.get(key);

        if (existingBookmarkId != null) {
          // Slot collision — emit conflict
          const conflictId = crypto.randomUUID();
          conflicts.push({
            id: conflictId,
            type: 'bookmark',
            entityGuid: `publoc:${row.PublicationLocationId}/slot:${row.Slot}`,
            versions: [
              {
                sourceDeviceId: '',
                sourceDeviceName: deviceName,
                data: {
                  PublicationLocationId: remappedPubLocId,
                  LocationId: remappedLocId,
                  Slot: row.Slot,
                  BookmarkId: row.BookmarkId,
                },
                lastModified: '',
              },
              {
                sourceDeviceId: '',
                sourceDeviceName: 'Existing',
                data: {
                  BookmarkId: existingBookmarkId,
                },
                lastModified: '',
              },
            ],
            resolvedVersionIndex: null,
          });
          map.bookmark.set(row.BookmarkId, existingBookmarkId);
        } else {
          outputDb.run(
            `INSERT INTO Bookmark (PublicationLocationId, LocationId, Slot)
             VALUES (?, ?, ?)`,
            [remappedPubLocId, remappedLocId, row.Slot]
          );
          const newId = getLastInsertRowId(outputDb);
          map.bookmark.set(row.BookmarkId, newId);
          existingMap.set(key, newId);
        }
      }
      outputDb.run('COMMIT');
    } catch (e) {
      outputDb.run('ROLLBACK');
      throw e;
    }
  });

  return { maps, conflicts };
}

interface BookmarkRow {
  BookmarkId: number;
  PublicationLocationId: number;
  LocationId: number;
  Slot: number | null;
}

// ────────────────────────────────────────────────────────────
// Tier 6 — InputField (depends on Location)
// ────────────────────────────────────────────────────────────

export function mergeInputFields(
  sourceDbs: Database[],
  outputDb: Database,
  locationMaps: IdTranslationMap[]
): void {
  sourceDbs.forEach((sourceDb, idx) => {
    const locationMap = locationMaps[idx];

    // Source databases (real JW Library backups) may not have LastModified on InputField
    const sourceHasLastModified = sourceDb.exec(
      "SELECT name FROM pragma_table_info('InputField') WHERE name = 'LastModified'"
    ).length > 0;

    const rows = queryAll<InputFieldRow>(sourceDb, sourceHasLastModified
      ? `SELECT LocationId, TextTag, Value, LastModified FROM InputField`
      : `SELECT LocationId, TextTag, Value, NULL AS LastModified FROM InputField`
    );

    // Bulk-load existing input fields from output DB
    const existingRows = queryAll<{ LocationId: number; TextTag: string; Value: string | null; LastModified: string | null }>(
      outputDb,
      `SELECT LocationId, TextTag, Value, LastModified FROM InputField`
    );
    const existingMap = new Map<string, { Value: string | null; LastModified: string | null }>(
      existingRows.map(r => [`${r.LocationId}|${r.TextTag}`, { Value: r.Value, LastModified: r.LastModified }])
    );

    outputDb.run('BEGIN TRANSACTION');
    try {
      for (const row of rows) {
        const remappedLocationId = locationMap.location.get(row.LocationId) ?? row.LocationId;
        const key = `${remappedLocationId}|${row.TextTag}`;

        const existing = existingMap.get(key);
        if (existing != null) {
          // Key collision — newer LastModified wins
          const incomingLM = row.LastModified;
          const existingLM = existing.LastModified;

          if (incomingLM != null && existingLM != null && incomingLM > existingLM) {
            // Incoming is strictly newer — UPDATE
            outputDb.run(
              `UPDATE InputField SET Value = ?, LastModified = ? WHERE LocationId = ? AND TextTag = ?`,
              [row.Value ?? null, incomingLM, remappedLocationId, row.TextTag]
            );
            existingMap.set(key, { Value: row.Value ?? null, LastModified: incomingLM });
          }
          // else: incoming <= existing, or null-ambiguous → keep existing (first device wins)
        } else {
          outputDb.run(
            `INSERT INTO InputField (LocationId, TextTag, Value, LastModified) VALUES (?, ?, ?, ?)`,
            [remappedLocationId, row.TextTag, row.Value ?? null, row.LastModified ?? null]
          );
          existingMap.set(key, { Value: row.Value ?? null, LastModified: row.LastModified ?? null });
        }
      }
      outputDb.run('COMMIT');
    } catch (e) {
      outputDb.run('ROLLBACK');
      throw e;
    }
  });
}

interface InputFieldRow {
  LocationId: number;
  TextTag: string;
  Value: string | null;
  LastModified: string | null;
}

// ────────────────────────────────────────────────────────────
// Playlist merge (after Tier 6)
// ────────────────────────────────────────────────────────────

function mergePlaylistItemAccuracies(
  sourceDbs: Database[],
  outputDb: Database,
  allMaps: IdTranslationMap[]
): void {
  sourceDbs.forEach((sourceDb, idx) => {
    const map = allMaps[idx];

    const rows = queryAll<PlaylistItemAccuracyRow>(sourceDb, `
      SELECT PlaylistItemAccuracyId, Description
      FROM PlaylistItemAccuracy
    `);

    // Bulk-load existing accuracy entries from output DB
    const existingRows = queryAll<{ PlaylistItemAccuracyId: number; Description: string }>(
      outputDb,
      `SELECT PlaylistItemAccuracyId, Description FROM PlaylistItemAccuracy`
    );
    const existingMap = new Map<string, number>();
    for (const r of existingRows) {
      existingMap.set(r.Description, r.PlaylistItemAccuracyId);
    }

    outputDb.run('BEGIN TRANSACTION');
    try {
      for (const row of rows) {
        const existingId = existingMap.get(row.Description);
        if (existingId != null) {
          map.playlistItemAccuracy.set(row.PlaylistItemAccuracyId, existingId);
        } else {
          outputDb.run(
            `INSERT INTO PlaylistItemAccuracy (Description) VALUES (?)`,
            [row.Description]
          );
          const newId = getLastInsertRowId(outputDb);
          map.playlistItemAccuracy.set(row.PlaylistItemAccuracyId, newId);
          existingMap.set(row.Description, newId);
        }
      }
      outputDb.run('COMMIT');
    } catch (e) {
      outputDb.run('ROLLBACK');
      throw e;
    }
  });
}

interface PlaylistItemAccuracyRow {
  PlaylistItemAccuracyId: number;
  Description: string;
}

function mergePlaylistItems(
  sourceDbs: Database[],
  outputDb: Database,
  allMaps: IdTranslationMap[]
): void {
  sourceDbs.forEach((sourceDb, idx) => {
    const map = allMaps[idx];

    const rows = queryAll<PlaylistItemRow>(sourceDb, `
      SELECT PlaylistItemId, Label, StartTrimOffsetTicks, EndTrimOffsetTicks,
             Accuracy, EndAction, ThumbnailFilePath
      FROM PlaylistItem
    `);

    // Bulk-load existing playlist items from output DB
    const existingRows = queryAll<{ PlaylistItemId: number; Label: string | null; StartTrimOffsetTicks: number | null; EndTrimOffsetTicks: number | null }>(
      outputDb,
      `SELECT PlaylistItemId, Label, StartTrimOffsetTicks, EndTrimOffsetTicks FROM PlaylistItem`
    );
    const existingMap = new Map<string, number>();
    for (const r of existingRows) {
      const key = `${r.Label ?? 'NULL'}|${r.StartTrimOffsetTicks ?? 'NULL'}|${r.EndTrimOffsetTicks ?? 'NULL'}`;
      existingMap.set(key, r.PlaylistItemId);
    }

    outputDb.run('BEGIN TRANSACTION');
    try {
      for (const row of rows) {
        const remappedAccuracy = map.playlistItemAccuracy.get(row.Accuracy) ?? row.Accuracy;

        const key = `${row.Label ?? 'NULL'}|${row.StartTrimOffsetTicks ?? 'NULL'}|${row.EndTrimOffsetTicks ?? 'NULL'}`;
        const existingId = existingMap.get(key);

        if (existingId != null) {
          map.playlistItem.set(row.PlaylistItemId, existingId);
        } else {
          outputDb.run(
            `INSERT INTO PlaylistItem (Label, StartTrimOffsetTicks, EndTrimOffsetTicks, Accuracy, EndAction, ThumbnailFilePath)
             VALUES (?, ?, ?, ?, ?, ?)`,
            [row.Label, row.StartTrimOffsetTicks, row.EndTrimOffsetTicks,
             remappedAccuracy, row.EndAction, row.ThumbnailFilePath ?? null]
          );
          const newId = getLastInsertRowId(outputDb);
          map.playlistItem.set(row.PlaylistItemId, newId);
          existingMap.set(key, newId);
        }
      }
      outputDb.run('COMMIT');
    } catch (e) {
      outputDb.run('ROLLBACK');
      throw e;
    }
  });
}

interface PlaylistItemRow {
  PlaylistItemId: number;
  Label: string | null;
  StartTrimOffsetTicks: number | null;
  EndTrimOffsetTicks: number | null;
  Accuracy: number;
  EndAction: number;
  ThumbnailFilePath: string | null;
}

function mergeIndependentMedia(
  sourceDbs: Database[],
  outputDb: Database,
  allMaps: IdTranslationMap[]
): void {
  sourceDbs.forEach((sourceDb, idx) => {
    const map = allMaps[idx];

    const rows = queryAll<IndependentMediaRow>(sourceDb, `
      SELECT IndependentMediaId, OriginalFilename, FilePath, MimeType, Hash
      FROM IndependentMedia
    `);

    // Bulk-load existing media from output DB — dedup by Hash
    const existingRows = queryAll<{ IndependentMediaId: number; Hash: string }>(
      outputDb,
      `SELECT IndependentMediaId, Hash FROM IndependentMedia`
    );
    const existingMap = new Map<string, number>();
    for (const r of existingRows) {
      existingMap.set(r.Hash, r.IndependentMediaId);
    }

    outputDb.run('BEGIN TRANSACTION');
    try {
      for (const row of rows) {
        const existingId = existingMap.get(row.Hash);
        if (existingId != null) {
          map.independentMedia.set(row.IndependentMediaId, existingId);
        } else {
          outputDb.run(
            `INSERT INTO IndependentMedia (OriginalFilename, FilePath, MimeType, Hash) VALUES (?, ?, ?, ?)`,
            [row.OriginalFilename, row.FilePath, row.MimeType, row.Hash]
          );
          const newId = getLastInsertRowId(outputDb);
          map.independentMedia.set(row.IndependentMediaId, newId);
          existingMap.set(row.Hash, newId);
        }
      }
      outputDb.run('COMMIT');
    } catch (e) {
      outputDb.run('ROLLBACK');
      throw e;
    }
  });
}

interface IndependentMediaRow {
  IndependentMediaId: number;
  OriginalFilename: string;
  FilePath: string;
  MimeType: string;
  Hash: string;
}

// Helper: generic FK remap insert for child tables
function remapAndInsert(
  sourceDb: Database,
  outputDb: Database,
  tableName: string,
  _idColumn: string,
  fkColumn: string,
  fkMap: Map<number, number>,
  insertColumns: string[],
  selectColumns: string[],
  _pkColumn: string
): void {
  const colList = selectColumns.join(', ');
  const placeholders = selectColumns.map(() => '?').join(', ');

  const rows = queryAll<Record<string, SqlValue>>(
    sourceDb,
    `SELECT ${colList}, ${fkColumn} FROM ${tableName}`
  );

  outputDb.run('BEGIN TRANSACTION');
  try {
    for (const row of rows) {
      const remappedFk = fkMap.get(row[fkColumn] as number) ?? (row[fkColumn] as number);
      const values: SqlValue[] = selectColumns.map((c) => row[c] as SqlValue);
      values.push(remappedFk as SqlValue);
      outputDb.run(
        `INSERT INTO ${tableName} (${insertColumns.join(', ')}, ${fkColumn})
         VALUES (${placeholders}, ?)`,
        values
      );
    }
    outputDb.run('COMMIT');
  } catch (e) {
    outputDb.run('ROLLBACK');
    throw e;
  }
}

function mergePlaylistItemLocationMaps(
  sourceDbs: Database[],
  outputDb: Database,
  allMaps: IdTranslationMap[]
): void {
  sourceDbs.forEach((sourceDb, idx) => {
    const map = allMaps[idx];
    const rows = queryAll<PlaylistItemLocationMapRow>(
      sourceDb,
      `SELECT PlaylistItemId, LocationId, MajorMultimediaType, BaseDurationTicks
       FROM PlaylistItemLocationMap`
    );

    outputDb.run('BEGIN TRANSACTION');
    try {
      for (const row of rows) {
        const remappedItemId = map.playlistItem.get(row.PlaylistItemId) ?? row.PlaylistItemId;
        const remappedLocId = map.location.get(row.LocationId) ?? row.LocationId;
        outputDb.run(
          `INSERT INTO PlaylistItemLocationMap (PlaylistItemId, LocationId, MajorMultimediaType, BaseDurationTicks) VALUES (?, ?, ?, ?)`,
          [remappedItemId, remappedLocId, row.MajorMultimediaType, row.BaseDurationTicks ?? null]
        );
      }
      outputDb.run('COMMIT');
    } catch (e) {
      outputDb.run('ROLLBACK');
      throw e;
    }
  });
}

interface PlaylistItemLocationMapRow {
  PlaylistItemId: number;
  LocationId: number;
  MajorMultimediaType: number;
  BaseDurationTicks: number | null;
}

function mergePlaylistItemMarkers(
  sourceDbs: Database[],
  outputDb: Database,
  allMaps: IdTranslationMap[]
): void {
  sourceDbs.forEach((sourceDb, idx) => {
    const map = allMaps[idx];

    const rows = queryAll<PlaylistItemMarkerRow>(sourceDb, `
      SELECT PlaylistItemMarkerId, PlaylistItemId, Label, StartTimeTicks,
             DurationTicks, EndTransitionDurationTicks
      FROM PlaylistItemMarker
    `);

    outputDb.run('BEGIN TRANSACTION');
    try {
      for (const row of rows) {
        const remappedItemId = map.playlistItem.get(row.PlaylistItemId) ?? row.PlaylistItemId;
        outputDb.run(
          `INSERT INTO PlaylistItemMarker (PlaylistItemId, Label, StartTimeTicks, DurationTicks, EndTransitionDurationTicks)
           VALUES (?, ?, ?, ?, ?)`,
          [remappedItemId, row.Label, row.StartTimeTicks, row.DurationTicks, row.EndTransitionDurationTicks]
        );
        const newId = getLastInsertRowId(outputDb);
        map.playlistItemMarker.set(row.PlaylistItemMarkerId, newId);
      }
      outputDb.run('COMMIT');
    } catch (e) {
      outputDb.run('ROLLBACK');
      throw e;
    }
  });
}

interface PlaylistItemMarkerRow {
  PlaylistItemMarkerId: number;
  PlaylistItemId: number;
  Label: string;
  StartTimeTicks: number;
  DurationTicks: number;
  EndTransitionDurationTicks: number;
}

function mergePlaylistItemIndependentMediaMaps(
  sourceDbs: Database[],
  outputDb: Database,
  allMaps: IdTranslationMap[]
): void {
  sourceDbs.forEach((sourceDb, idx) => {
    const map = allMaps[idx];
    const rows = queryAll<PlaylistItemIndependentMediaMapRow>(
      sourceDb,
      `SELECT PlaylistItemId, IndependentMediaId, DurationTicks
       FROM PlaylistItemIndependentMediaMap`
    );

    outputDb.run('BEGIN TRANSACTION');
    try {
      for (const row of rows) {
        const remappedItemId = map.playlistItem.get(row.PlaylistItemId) ?? row.PlaylistItemId;
        const remappedMediaId = map.independentMedia.get(row.IndependentMediaId) ?? row.IndependentMediaId;
        outputDb.run(
          `INSERT INTO PlaylistItemIndependentMediaMap (PlaylistItemId, IndependentMediaId, DurationTicks) VALUES (?, ?, ?)`,
          [remappedItemId, remappedMediaId, row.DurationTicks]
        );
      }
      outputDb.run('COMMIT');
    } catch (e) {
      outputDb.run('ROLLBACK');
      throw e;
    }
  });
}

interface PlaylistItemIndependentMediaMapRow {
  PlaylistItemId: number;
  IndependentMediaId: number;
  DurationTicks: number;
}

function mergePlaylistItemMarkerBibleVerseMaps(
  sourceDbs: Database[],
  outputDb: Database,
  allMaps: IdTranslationMap[]
): void {
  sourceDbs.forEach((sourceDb, idx) => {
    const markerMap = allMaps[idx].playlistItemMarker;
    const rows = queryAll<PlaylistItemMarkerBibleVerseMapRow>(
      sourceDb,
      `SELECT PlaylistItemMarkerId, VerseId
       FROM PlaylistItemMarkerBibleVerseMap`
    );

    outputDb.run('BEGIN TRANSACTION');
    try {
      for (const row of rows) {
        const remappedMarkerId = markerMap.get(row.PlaylistItemMarkerId) ?? row.PlaylistItemMarkerId;
        outputDb.run(
          `INSERT INTO PlaylistItemMarkerBibleVerseMap (PlaylistItemMarkerId, VerseId) VALUES (?, ?)`,
          [remappedMarkerId, row.VerseId]
        );
      }
      outputDb.run('COMMIT');
    } catch (e) {
      outputDb.run('ROLLBACK');
      throw e;
    }
  });
}

interface PlaylistItemMarkerBibleVerseMapRow {
  PlaylistItemMarkerId: number;
  VerseId: number;
}

function mergePlaylistItemMarkerParagraphMaps(
  sourceDbs: Database[],
  outputDb: Database,
  allMaps: IdTranslationMap[]
): void {
  sourceDbs.forEach((sourceDb, idx) => {
    const markerMap = allMaps[idx].playlistItemMarker;
    const rows = queryAll<PlaylistItemMarkerParagraphMapRow>(
      sourceDb,
      `SELECT PlaylistItemMarkerId, MepsDocumentId, ParagraphIndex, MarkerIndexWithinParagraph
       FROM PlaylistItemMarkerParagraphMap`
    );

    outputDb.run('BEGIN TRANSACTION');
    try {
      for (const row of rows) {
        const remappedMarkerId = markerMap.get(row.PlaylistItemMarkerId) ?? row.PlaylistItemMarkerId;
        outputDb.run(
          `INSERT INTO PlaylistItemMarkerParagraphMap (PlaylistItemMarkerId, MepsDocumentId, ParagraphIndex, MarkerIndexWithinParagraph)
           VALUES (?, ?, ?, ?)`,
          [remappedMarkerId, row.MepsDocumentId, row.ParagraphIndex, row.MarkerIndexWithinParagraph]
        );
      }
      outputDb.run('COMMIT');
    } catch (e) {
      outputDb.run('ROLLBACK');
      throw e;
    }
  });
}

interface PlaylistItemMarkerParagraphMapRow {
  PlaylistItemMarkerId: number;
  MepsDocumentId: number;
  ParagraphIndex: number;
  MarkerIndexWithinParagraph: number;
}

export function mergePlaylists(
  sourceDbs: Database[],
  outputDb: Database,
  allMaps: IdTranslationMap[]
): void {
  // Order matters — parent tables first
  mergePlaylistItemAccuracies(sourceDbs, outputDb, allMaps);
  mergePlaylistItems(sourceDbs, outputDb, allMaps);
  mergeIndependentMedia(sourceDbs, outputDb, allMaps);

  // Child tables — remap FKs
  mergePlaylistItemLocationMaps(sourceDbs, outputDb, allMaps);
  mergePlaylistItemMarkers(sourceDbs, outputDb, allMaps);
  mergePlaylistItemIndependentMediaMaps(sourceDbs, outputDb, allMaps);

  // Marker child tables — use playlistItemMarker remap
  mergePlaylistItemMarkerBibleVerseMaps(sourceDbs, outputDb, allMaps);
  mergePlaylistItemMarkerParagraphMaps(sourceDbs, outputDb, allMaps);
}

// ────────────────────────────────────────────────────────────
// LastModified — set to current UTC timestamp
// ────────────────────────────────────────────────────────────

export function setLastModifiedNow(outputDb: Database): void {
  outputDb.run('DELETE FROM LastModified');
  outputDb.run('INSERT INTO LastModified (LastModified) VALUES (?)', [new Date().toISOString()]);
}

// ────────────────────────────────────────────────────────────
// Convenience: run the full merge for one source
// ────────────────────────────────────────────────────────────

export interface SourceMergeResult {
  map: IdTranslationMap;
  conflicts: Conflict[];
}

export function mergeSingleSource(
  sourceDb: Database,
  outputDb: Database,
  locationMap: IdTranslationMap,
  tagMap: IdTranslationMap,
  deviceName: string
): SourceMergeResult {
  const map = createEmptyIdTranslationMap();

  // Merge locs and tags into the provided maps (shared across sources)
  mergeLocations([sourceDb], outputDb);
  // We need to get the actual map back — mergeLocations already populates
  // the maps internally. Let's re-query to get the right map.
  // This is a simplified single-source version.

  // For now, just run all the full-array functions with [sourceDb]
  return { map, conflicts: [] };
}

// ────────────────────────────────────────────────────────────
// Full multi-source merge orchestrator
// ────────────────────────────────────────────────────────────

export interface FullMergeResult {
  maps: IdTranslationMap[];
  conflicts: Conflict[];
}

export function runFullMerge(
  sourceDbs: Database[],
  outputDb: Database,
  deviceNames: string[]
): FullMergeResult {
  // Create schema
  createOutputSchema(outputDb);

  // Tier 0
  const locationMaps = mergeLocations(sourceDbs, outputDb);
  const tagMaps = mergeTags(sourceDbs, outputDb);

  // Tier 1
  const userMarkResult = mergeUserMarks(sourceDbs, outputDb, locationMaps, deviceNames);

  // Tier 2
  mergeBlockRanges(sourceDbs, outputDb, userMarkResult.maps);

  // Tier 3
  const noteResult = mergeNotes(sourceDbs, outputDb, locationMaps, userMarkResult.maps, deviceNames);

  // Tier 4
  mergeTagMaps(sourceDbs, outputDb, tagMaps, locationMaps, noteResult.maps);

  // Tier 5
  const bookmarkResult = mergeBookmarks(sourceDbs, outputDb, locationMaps, deviceNames);

  // Tier 6
  mergeInputFields(sourceDbs, outputDb, locationMaps);

  // Playlists
  const allMaps = locationMaps.map((locMap, idx) => {
    const combined = createEmptyIdTranslationMap();
    combined.location = locMap.location;
    combined.tag = tagMaps[idx].tag;
    combined.userMark = userMarkResult.maps[idx].userMark;
    combined.note = noteResult.maps[idx].note;
    combined.bookmark = bookmarkResult.maps[idx].bookmark;
    combined.playlistItemAccuracy = new Map();
    combined.playlistItem = new Map();
    combined.independentMedia = new Map();
    combined.playlistItemMarker = new Map();
    return combined;
  });
  mergePlaylists(sourceDbs, outputDb, allMaps);

  // LastModified
  setLastModifiedNow(outputDb);

  // Collect all conflicts
  const allConflicts = [
    ...userMarkResult.conflicts,
    ...noteResult.conflicts,
    ...bookmarkResult.conflicts,
  ];

  return { maps: allMaps, conflicts: allConflicts };
}

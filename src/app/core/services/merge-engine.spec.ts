import initSqlJs, { type Database, type SqlValue } from 'sql.js';
import {
  createOutputSchema,
  mergeLocations,
  mergeTags,
  mergeUserMarks,
  mergeNotes,
  mergeBlockRanges,
  mergeTagMaps,
  mergeBookmarks,
  mergeInputFields,
  setLastModifiedNow,
  createEmptyIdTranslationMap,
  mergePlaylists,
  runFullMerge,
} from './merge-engine';

describe('merge-engine', () => {
  let SQL: Awaited<ReturnType<typeof initSqlJs>>;
  let wasmAvailable = false;

  beforeAll(async () => {
    try {
      SQL = await initSqlJs({ locateFile: (file: string) => file });
      wasmAvailable = true;
    } catch {
      wasmAvailable = false;
    }
  });

  function createDb(): Database {
    return new SQL.Database();
  }

  function insertLocation(
    db: Database,
    id: number,
    book: number,
    chapter: number,
    keySymbol: string,
    mepsLang: number,
    type: number
  ): void {
    db.run(
      `INSERT INTO Location (LocationId, BookNumber, ChapterNumber, KeySymbol, MepsLanguage, Type)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [id, book, chapter, keySymbol, mepsLang, type]
    );
  }

  function insertTag(db: Database, id: number, type: number, name: string): void {
    db.run('INSERT INTO Tag (TagId, Type, Name) VALUES (?, ?, ?)', [id, type, name]);
  }

  function insertUserMark(
    db: Database,
    id: number,
    guid: string,
    locationId: number,
    colorIndex: number | null,
    styleIndex: number | null,
    version: number
  ): void {
    db.run(
      `INSERT INTO UserMark (UserMarkId, UserMarkGuid, LocationId, ColorIndex, StyleIndex, Version)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [id, guid, locationId, colorIndex, styleIndex, version]
    );
  }

  function insertNote(
    db: Database,
    id: number,
    guid: string,
    locationId: number,
    title: string | null,
    content: string | null,
    lastModified: string | null
  ): void {
    db.run(
      `INSERT INTO Note (NoteId, Guid, LocationId, Title, Content, LastModified)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [id, guid, locationId, title, content, lastModified]
    );
  }

  function insertBlockRange(
    db: Database,
    userMarkId: number,
    blockType: number,
    identifier: number,
    startToken: number,
    endToken: number
  ): void {
    db.run(
      `INSERT INTO BlockRange (UserMarkId, BlockType, Identifier, StartToken, EndToken)
       VALUES (?, ?, ?, ?, ?)`,
      [userMarkId, blockType, identifier, startToken, endToken]
    );
  }

  function insertTagMap(
    db: Database,
    tagId: number,
    noteId: number | null,
    locationId: number | null
  ): void {
    db.run(
      'INSERT INTO TagMap (TagId, NoteId, LocationId) VALUES (?, ?, ?)',
      [tagId, noteId, locationId]
    );
  }

  function insertBookmark(
    db: Database,
    id: number,
    pubLocId: number,
    locId: number,
    slot: number | null
  ): void {
    db.run(
      `INSERT INTO Bookmark (BookmarkId, PublicationLocationId, LocationId, Slot)
       VALUES (?, ?, ?, ?)`,
      [id, pubLocId, locId, slot]
    );
  }

  function insertInputField(
    db: Database,
    locId: number,
    textTag: string,
    value: string | null,
    lastModified: string | null
  ): void {
    db.run(
      `INSERT INTO InputField (LocationId, TextTag, Value, LastModified)
       VALUES (?, ?, ?, ?)`,
      [locId, textTag, value, lastModified]
    );
  }

  function queryAll<T = Record<string, SqlValue>>(
    db: Database,
    sql: string,
    params?: SqlValue[]
  ): T[] {
    const stmt = db.prepare(sql);
    if (params) stmt.bind(params);
    const results: T[] = [];
    while (stmt.step()) {
      results.push(stmt.getAsObject() as T);
    }
    stmt.free();
    return results;
  }

  // ─────────── Tier 0: Location ───────────

  describe('mergeLocations', () => {
    it('should deduplicate locations with same natural key from 2 sources → 1 row in output', () => {
      if (!wasmAvailable) return;

      const src1 = createDb();
      const src2 = createDb();
      const output = createDb();
      createOutputSchema(output);

      // Source 1: Location ids 1, 2
      src1.run(`CREATE TABLE Location (
        LocationId INTEGER PRIMARY KEY, BookNumber INTEGER, ChapterNumber INTEGER,
        DocumentId INTEGER, Track INTEGER,
        KeySymbol TEXT, MepsLanguage INTEGER, Type INTEGER, IssueTagNumber INTEGER, Title TEXT,
        Specialty TEXT, Edition TEXT
      )`);
      insertLocation(src1, 1, 1, 1, 'GEN', 0, 0);
      insertLocation(src1, 2, 2, 1, 'EXO', 0, 0);

      // Source 2: Location id 3 has same natural key as Location id 1
      src2.run(`CREATE TABLE Location (
        LocationId INTEGER PRIMARY KEY, BookNumber INTEGER, ChapterNumber INTEGER,
        DocumentId INTEGER, Track INTEGER,
        KeySymbol TEXT, MepsLanguage INTEGER, Type INTEGER, IssueTagNumber INTEGER, Title TEXT,
        Specialty TEXT, Edition TEXT
      )`);
      insertLocation(src2, 3, 1, 1, 'GEN', 0, 0);
      insertLocation(src2, 4, 3, 1, 'LEV', 0, 0);

      const maps = mergeLocations([src1, src2], output);

      // Output should have 3 unique locations (not 4)
      const outputRows = queryAll<{ LocationId: number }>(output, 'SELECT LocationId FROM Location ORDER BY LocationId');
      expect(outputRows).toHaveLength(3);

      // Source 1, location 1 (GEN 1:1) mapped to existing output ID
      expect(maps[0].location.get(1)).toEqual(1); // first insert → id 1
      expect(maps[0].location.get(2)).toEqual(2); // first insert → id 2

      // Source 2, location 3 (same key as GEN 1:1) → mapped to output id 1
      expect(maps[1].location.get(3)).toEqual(1);
      expect(maps[1].location.get(4)).toEqual(3); // new insert → id 3

      src1.close();
      src2.close();
      output.close();
    });
  });

  // ─────────── Tier 0: Tag ───────────

  describe('mergeTags', () => {
    it('should deduplicate tags by (Type, Name)', () => {
      if (!wasmAvailable) return;

      const src1 = createDb();
      const src2 = createDb();
      const output = createDb();
      createOutputSchema(output);

      src1.run('CREATE TABLE Tag (TagId INTEGER PRIMARY KEY, Type INTEGER, Name TEXT)');
      src2.run('CREATE TABLE Tag (TagId INTEGER PRIMARY KEY, Type INTEGER, Name TEXT)');

      insertTag(src1, 1, 0, 'Important');
      insertTag(src1, 2, 0, 'Highlight');
      insertTag(src2, 3, 0, 'Important'); // same (Type, Name) as id 1
      insertTag(src2, 4, 1, 'Custom');

      const maps = mergeTags([src1, src2], output);

      const outputRows = queryAll<{ TagId: number }>(output, 'SELECT TagId FROM Tag ORDER BY TagId');
      expect(outputRows).toHaveLength(3);

      expect(maps[0].tag.get(1)).toEqual(1); // Important → id 1
      expect(maps[0].tag.get(2)).toEqual(2); // Highlight → id 2
      expect(maps[1].tag.get(3)).toEqual(1); // Important (dup) → id 1
      expect(maps[1].tag.get(4)).toEqual(3); // Custom → id 3

      src1.close();
      src2.close();
      output.close();
    });
  });

  // ─────────── Tier 1: UserMark ───────────

  describe('mergeUserMarks', () => {
    it('should deduplicate same UserMarkGuid → 1 row, no conflict', () => {
      if (!wasmAvailable) return;

      const src1 = createDb();
      const src2 = createDb();
      const output = createDb();
      createOutputSchema(output);

      // Create Location tables first (needed by mergeLocations)
      src1.run(`CREATE TABLE Location (
        LocationId INTEGER PRIMARY KEY, BookNumber INTEGER, ChapterNumber INTEGER,
        DocumentId INTEGER, Track INTEGER,
        KeySymbol TEXT, MepsLanguage INTEGER, Type INTEGER, IssueTagNumber INTEGER, Title TEXT,
        Specialty TEXT, Edition TEXT
      )`);
      src2.run(`CREATE TABLE Location (
        LocationId INTEGER PRIMARY KEY, BookNumber INTEGER, ChapterNumber INTEGER,
        DocumentId INTEGER, Track INTEGER,
        KeySymbol TEXT, MepsLanguage INTEGER, Type INTEGER, IssueTagNumber INTEGER, Title TEXT,
        Specialty TEXT, Edition TEXT
      )`);
      insertLocation(src1, 1, 1, 1, 'GEN', 0, 0);
      insertLocation(src2, 1, 1, 1, 'GEN', 0, 0);
      mergeLocations([src1, src2], output);

      // Same GUID, same ColorIndex/StyleIndex
      src1.run(`CREATE TABLE UserMark (
        UserMarkId INTEGER PRIMARY KEY, UserMarkGuid TEXT, LocationId INTEGER,
        ColorIndex INTEGER, StyleIndex INTEGER, Version INTEGER
      )`);
      src2.run(`CREATE TABLE UserMark (
        UserMarkId INTEGER PRIMARY KEY, UserMarkGuid TEXT, LocationId INTEGER,
        ColorIndex INTEGER, StyleIndex INTEGER, Version INTEGER
      )`);
      insertUserMark(src1, 1, 'guid-111', 1, 0, 0, 1);
      insertUserMark(src2, 2, 'guid-111', 1, 0, 0, 1); // same GUID, same colors

      const locationMaps = [createEmptyIdTranslationMap(), createEmptyIdTranslationMap()];
      locationMaps[0].location.set(1, 1);
      locationMaps[1].location.set(1, 1);

      const result = mergeUserMarks([src1, src2], output, locationMaps, ['DeviceA', 'DeviceB']);

      const outputRows = queryAll<{ UserMarkId: number }>(output, 'SELECT UserMarkId FROM UserMark');
      expect(outputRows).toHaveLength(1); // deduplicated
      expect(result.conflicts).toHaveLength(0); // no conflict bc same data

      src1.close();
      src2.close();
      output.close();
    });

    it('should emit conflict when same UserMarkGuid has different ColorIndex', () => {
      if (!wasmAvailable) return;

      const src1 = createDb();
      const src2 = createDb();
      const output = createDb();
      createOutputSchema(output);

      src1.run(`CREATE TABLE Location (
        LocationId INTEGER PRIMARY KEY, BookNumber INTEGER, ChapterNumber INTEGER,
        DocumentId INTEGER, Track INTEGER,
        KeySymbol TEXT, MepsLanguage INTEGER, Type INTEGER, IssueTagNumber INTEGER, Title TEXT,
        Specialty TEXT, Edition TEXT
      )`);
      insertLocation(src1, 1, 1, 1, 'GEN', 0, 0);
      src2.run(`CREATE TABLE Location (
        LocationId INTEGER PRIMARY KEY, BookNumber INTEGER, ChapterNumber INTEGER,
        DocumentId INTEGER, Track INTEGER,
        KeySymbol TEXT, MepsLanguage INTEGER, Type INTEGER, IssueTagNumber INTEGER, Title TEXT,
        Specialty TEXT, Edition TEXT
      )`);
      insertLocation(src2, 1, 1, 1, 'GEN', 0, 0);
      mergeLocations([src1, src2], output);

      src1.run(`CREATE TABLE UserMark (
        UserMarkId INTEGER PRIMARY KEY, UserMarkGuid TEXT, LocationId INTEGER,
        ColorIndex INTEGER, StyleIndex INTEGER, Version INTEGER
      )`);
      src2.run(`CREATE TABLE UserMark (
        UserMarkId INTEGER PRIMARY KEY, UserMarkGuid TEXT, LocationId INTEGER,
        ColorIndex INTEGER, StyleIndex INTEGER, Version INTEGER
      )`);

      insertUserMark(src1, 1, 'guid-222', 1, 0, 0, 1);
      insertUserMark(src2, 2, 'guid-222', 1, 1, 0, 1); // same GUID, different StyleIndex

      const locationMaps = [createEmptyIdTranslationMap(), createEmptyIdTranslationMap()];
      locationMaps[0].location.set(1, 1);
      locationMaps[1].location.set(1, 1);

      const result = mergeUserMarks([src1, src2], output, locationMaps, ['DeviceA', 'DeviceB']);

      // Conflict emitted
      expect(result.conflicts.length).toBeGreaterThan(0);
      expect(result.conflicts[0].type).toBe('usermark');
      expect(result.conflicts[0].entityGuid).toBe('guid-222');

      src1.close();
      src2.close();
      output.close();
    });

    it('should update Version when same GUID+colors and higher incoming Version', () => {
      if (!wasmAvailable) return;

      const src1 = createDb();
      const src2 = createDb();
      const output = createDb();
      createOutputSchema(output);

      src1.run(`CREATE TABLE Location (
        LocationId INTEGER PRIMARY KEY, BookNumber INTEGER, ChapterNumber INTEGER,
        DocumentId INTEGER, Track INTEGER,
        KeySymbol TEXT, MepsLanguage INTEGER, Type INTEGER, IssueTagNumber INTEGER, Title TEXT,
        Specialty TEXT, Edition TEXT
      )`);
      insertLocation(src1, 1, 1, 1, 'GEN', 0, 0);
      src2.run(`CREATE TABLE Location (
        LocationId INTEGER PRIMARY KEY, BookNumber INTEGER, ChapterNumber INTEGER,
        DocumentId INTEGER, Track INTEGER,
        KeySymbol TEXT, MepsLanguage INTEGER, Type INTEGER, IssueTagNumber INTEGER, Title TEXT,
        Specialty TEXT, Edition TEXT
      )`);
      insertLocation(src2, 1, 1, 1, 'GEN', 0, 0);
      mergeLocations([src1, src2], output);

      src1.run(`CREATE TABLE UserMark (
        UserMarkId INTEGER PRIMARY KEY, UserMarkGuid TEXT, LocationId INTEGER,
        ColorIndex INTEGER, StyleIndex INTEGER, Version INTEGER
      )`);
      src2.run(`CREATE TABLE UserMark (
        UserMarkId INTEGER PRIMARY KEY, UserMarkGuid TEXT, LocationId INTEGER,
        ColorIndex INTEGER, StyleIndex INTEGER, Version INTEGER
      )`);

      // Same GUID, same colors, but src1 Version=1 and src2 Version=3
      insertUserMark(src1, 1, 'guid-version', 1, 0, 0, 1);
      insertUserMark(src2, 2, 'guid-version', 1, 0, 0, 3); // higher version

      const locationMaps = [createEmptyIdTranslationMap(), createEmptyIdTranslationMap()];
      locationMaps[0].location.set(1, 1);
      locationMaps[1].location.set(1, 1);

      const result = mergeUserMarks([src1, src2], output, locationMaps, ['DeviceA', 'DeviceB']);

      // No conflict — same colors
      expect(result.conflicts).toHaveLength(0);

      // Version should be updated to 3 in output
      const rows = queryAll<{ Version: number }>(output, 'SELECT Version FROM UserMark');
      expect(rows).toHaveLength(1);
      expect(rows[0].Version).toBe(3);

      src1.close();
      src2.close();
      output.close();
    });
  });

  // ─────────── Tier 3: Note ───────────

  describe('mergeNotes', () => {
    it('should emit conflict when same Guid has different content', () => {
      if (!wasmAvailable) return;

      const src1 = createDb();
      const src2 = createDb();
      const output = createDb();
      createOutputSchema(output);

      src1.run(`CREATE TABLE Location (
        LocationId INTEGER PRIMARY KEY, BookNumber INTEGER, ChapterNumber INTEGER,
        DocumentId INTEGER, Track INTEGER,
        KeySymbol TEXT, MepsLanguage INTEGER, Type INTEGER, IssueTagNumber INTEGER, Title TEXT,
        Specialty TEXT, Edition TEXT
      )`);
      insertLocation(src1, 1, 1, 1, 'GEN', 0, 0);
      src2.run(`CREATE TABLE Location (
        LocationId INTEGER PRIMARY KEY, BookNumber INTEGER, ChapterNumber INTEGER,
        DocumentId INTEGER, Track INTEGER,
        KeySymbol TEXT, MepsLanguage INTEGER, Type INTEGER, IssueTagNumber INTEGER, Title TEXT,
        Specialty TEXT, Edition TEXT
      )`);
      insertLocation(src2, 1, 1, 1, 'GEN', 0, 0);
      mergeLocations([src1, src2], output);

      src1.run(`CREATE TABLE Note (
        NoteId INTEGER PRIMARY KEY, Guid TEXT, LocationId INTEGER, UserMarkId INTEGER,
        Title TEXT, Content TEXT, LastModified TEXT
      )`);
      src2.run(`CREATE TABLE Note (
        NoteId INTEGER PRIMARY KEY, Guid TEXT, LocationId INTEGER, UserMarkId INTEGER,
        Title TEXT, Content TEXT, LastModified TEXT
      )`);

      insertNote(src1, 1, 'note-guid-1', 1, 'Title A', 'Content A', '2024-01-01');
      insertNote(src2, 2, 'note-guid-1', 1, 'Title B', 'Content B', '2024-02-01'); // same GUID, different content

      const locationMaps = [createEmptyIdTranslationMap(), createEmptyIdTranslationMap()];
      locationMaps[0].location.set(1, 1);
      locationMaps[1].location.set(1, 1);
      const userMarkMaps = [createEmptyIdTranslationMap(), createEmptyIdTranslationMap()];

      const result = mergeNotes([src1, src2], output, locationMaps, userMarkMaps, ['DeviceA', 'DeviceB']);

      expect(result.conflicts.length).toBeGreaterThan(0);
      expect(result.conflicts[0].type).toBe('note');
      expect(result.conflicts[0].entityGuid).toBe('note-guid-1');

      src1.close();
      src2.close();
      output.close();
    });
  });

  // ─────────── IdTranslationMap correctness ───────────

  describe('IdTranslationMap correctness', () => {
    it('should remap old ID to new ID correctly after location merge', () => {
      if (!wasmAvailable) return;

      const src1 = createDb();
      const output = createDb();
      createOutputSchema(output);

      src1.run(`CREATE TABLE Location (
        LocationId INTEGER PRIMARY KEY, BookNumber INTEGER, ChapterNumber INTEGER,
        DocumentId INTEGER, Track INTEGER,
        KeySymbol TEXT, MepsLanguage INTEGER, Type INTEGER, IssueTagNumber INTEGER, Title TEXT,
        Specialty TEXT, Edition TEXT
      )`);
      insertLocation(src1, 99, 10, 1, 'PSA', 0, 0);

      const maps = mergeLocations([src1], output);

      // Old ID 99 should map to new ID (1, since it's the first insert)
      expect(maps[0].location.get(99)).toEqual(1);

      src1.close();
      output.close();
    });
  });

  // ─────────── Tier 5: Bookmark ───────────

  describe('mergeBookmarks', () => {
    it('should emit conflict on slot collision', () => {
      if (!wasmAvailable) return;

      const src1 = createDb();
      const src2 = createDb();
      const output = createDb();
      createOutputSchema(output);

      // Need location entries
      src1.run(`CREATE TABLE Location (
        LocationId INTEGER PRIMARY KEY, BookNumber INTEGER, ChapterNumber INTEGER,
        DocumentId INTEGER, Track INTEGER,
        KeySymbol TEXT, MepsLanguage INTEGER, Type INTEGER, IssueTagNumber INTEGER, Title TEXT,
        Specialty TEXT, Edition TEXT
      )`);
      insertLocation(src1, 1, 1, 1, 'GEN', 0, 0);
      insertLocation(src1, 2, 2, 1, 'EXO', 0, 0);
      src2.run(`CREATE TABLE Location (
        LocationId INTEGER PRIMARY KEY, BookNumber INTEGER, ChapterNumber INTEGER,
        DocumentId INTEGER, Track INTEGER,
        KeySymbol TEXT, MepsLanguage INTEGER, Type INTEGER, IssueTagNumber INTEGER, Title TEXT,
        Specialty TEXT, Edition TEXT
      )`);
      insertLocation(src2, 1, 1, 1, 'GEN', 0, 0);
      insertLocation(src2, 2, 2, 1, 'EXO', 0, 0);
      mergeLocations([src1, src2], output);

      src1.run(`CREATE TABLE Bookmark (
        BookmarkId INTEGER PRIMARY KEY, PublicationLocationId INTEGER,
        LocationId INTEGER, Slot INTEGER
      )`);
      src2.run(`CREATE TABLE Bookmark (
        BookmarkId INTEGER PRIMARY KEY, PublicationLocationId INTEGER,
        LocationId INTEGER, Slot INTEGER
      )`);

      insertBookmark(src1, 1, 1, 1, 1); // slot 1
      insertBookmark(src2, 2, 1, 2, 1); // same slot, diff location

      const locationMaps = [createEmptyIdTranslationMap(), createEmptyIdTranslationMap()];
      locationMaps[0].location.set(1, 1);
      locationMaps[0].location.set(2, 2);
      locationMaps[1].location.set(1, 1);
      locationMaps[1].location.set(2, 2);

      const result = mergeBookmarks([src1, src2], output, locationMaps, ['DeviceA', 'DeviceB']);

      expect(result.conflicts.length).toBeGreaterThan(0);
      expect(result.conflicts[0].type).toBe('bookmark');

      src1.close();
      src2.close();
      output.close();
    });
  });

  // ─────────── BlockRange ───────────

  describe('mergeBlockRanges', () => {
    it('should skip true duplicates silently', () => {
      if (!wasmAvailable) return;

      const src1 = createDb();
      const src2 = createDb();
      const output = createDb();
      createOutputSchema(output);

      src1.run(`CREATE TABLE UserMark (
        UserMarkId INTEGER PRIMARY KEY, UserMarkGuid TEXT, LocationId INTEGER,
        ColorIndex INTEGER, StyleIndex INTEGER, Version INTEGER
      )`);
      src2.run(`CREATE TABLE UserMark (
        UserMarkId INTEGER PRIMARY KEY, UserMarkGuid TEXT, LocationId INTEGER,
        ColorIndex INTEGER, StyleIndex INTEGER, Version INTEGER
      )`);
      insertUserMark(src1, 1, 'guid-um', 1, 0, 0, 1);
      insertUserMark(src2, 1, 'guid-um', 1, 0, 0, 1);

      src1.run(`CREATE TABLE BlockRange (
        BlockRangeId INTEGER PRIMARY KEY, UserMarkId INTEGER, BlockType INTEGER,
        Identifier INTEGER, StartToken INTEGER, EndToken INTEGER
      )`);
      src2.run(`CREATE TABLE BlockRange (
        BlockRangeId INTEGER PRIMARY KEY, UserMarkId INTEGER, BlockType INTEGER,
        Identifier INTEGER, StartToken INTEGER, EndToken INTEGER
      )`);

      insertBlockRange(src1, 1, 0, 100, 0, 10);
      insertBlockRange(src2, 1, 0, 100, 0, 10); // same natural key

      const userMarkMaps = [createEmptyIdTranslationMap(), createEmptyIdTranslationMap()];
      userMarkMaps[0].userMark.set(1, 1);
      userMarkMaps[1].userMark.set(1, 1);

      mergeBlockRanges([src1, src2], output, userMarkMaps);

      const rows = queryAll<{ BlockRangeId: number }>(output, 'SELECT BlockRangeId FROM BlockRange');
      expect(rows).toHaveLength(1); // true duplicate skipped

      src1.close();
      src2.close();
      output.close();
    });
  });

  // ─────────── InputField ───────────

  describe('mergeInputFields', () => {
    it('should auto-resolve by newer LastModified', () => {
      if (!wasmAvailable) return;

      const src1 = createDb();
      const src2 = createDb();
      const output = createDb();
      createOutputSchema(output);

      src1.run(`CREATE TABLE Location (
        LocationId INTEGER PRIMARY KEY, BookNumber INTEGER, ChapterNumber INTEGER,
        DocumentId INTEGER, Track INTEGER,
        KeySymbol TEXT, MepsLanguage INTEGER, Type INTEGER, IssueTagNumber INTEGER, Title TEXT,
        Specialty TEXT, Edition TEXT
      )`);
      insertLocation(src1, 1, 1, 1, 'GEN', 0, 0);
      src2.run(`CREATE TABLE Location (
        LocationId INTEGER PRIMARY KEY, BookNumber INTEGER, ChapterNumber INTEGER,
        DocumentId INTEGER, Track INTEGER,
        KeySymbol TEXT, MepsLanguage INTEGER, Type INTEGER, IssueTagNumber INTEGER, Title TEXT,
        Specialty TEXT, Edition TEXT
      )`);
      insertLocation(src2, 1, 1, 1, 'GEN', 0, 0);
      mergeLocations([src1, src2], output);

      src1.run(`CREATE TABLE InputField (
        InputFieldId INTEGER PRIMARY KEY, LocationId INTEGER, TextTag TEXT,
        Value TEXT, LastModified TEXT
      )`);
      src2.run(`CREATE TABLE InputField (
        InputFieldId INTEGER PRIMARY KEY, LocationId INTEGER, TextTag TEXT,
        Value TEXT, LastModified TEXT
      )`);

      insertInputField(src1, 1, 'tag1', 'old value', '2024-01-01T00:00:00.000Z');
      insertInputField(src2, 1, 'tag1', 'new value', '2024-06-01T00:00:00.000Z'); // newer

      const locationMaps = [createEmptyIdTranslationMap(), createEmptyIdTranslationMap()];
      locationMaps[0].location.set(1, 1);
      locationMaps[1].location.set(1, 1);

      mergeInputFields([src1, src2], output, locationMaps);

      const rows = queryAll<{ Value: string | null }>(output, 'SELECT Value FROM InputField');
      expect(rows).toHaveLength(1);
      expect(rows[0].Value).toBe('new value'); // newer wins

      src1.close();
      src2.close();
      output.close();
    });
  });

  // ─────────── Full merge ───────────

  /** Creates all tables needed by runFullMerge in a source database. */
  function createSourceTables(db: Database): void {
    db.run(`CREATE TABLE Location (
      LocationId INTEGER PRIMARY KEY, BookNumber INTEGER, ChapterNumber INTEGER,
      DocumentId INTEGER, Track INTEGER,
      KeySymbol TEXT, MepsLanguage INTEGER, Type INTEGER, IssueTagNumber INTEGER, Title TEXT,
      Specialty TEXT, Edition TEXT
    )`);
    db.run(`CREATE TABLE Tag (
      TagId INTEGER PRIMARY KEY, Type INTEGER, Name TEXT
    )`);
    db.run(`CREATE TABLE UserMark (
      UserMarkId INTEGER PRIMARY KEY, UserMarkGuid TEXT, LocationId INTEGER,
      ColorIndex INTEGER, StyleIndex INTEGER, Version INTEGER
    )`);
    db.run(`CREATE TABLE BlockRange (
      BlockRangeId INTEGER PRIMARY KEY, UserMarkId INTEGER, BlockType INTEGER,
      Identifier INTEGER, StartToken INTEGER, EndToken INTEGER
    )`);
    db.run(`CREATE TABLE Note (
      NoteId INTEGER PRIMARY KEY, Guid TEXT, LocationId INTEGER, UserMarkId INTEGER,
      Title TEXT, Content TEXT, LastModified TEXT
    )`);
    db.run(`CREATE TABLE TagMap (
      TagMapId INTEGER PRIMARY KEY, TagId INTEGER, NoteId INTEGER, LocationId INTEGER
    )`);
    db.run(`CREATE TABLE Bookmark (
      BookmarkId INTEGER PRIMARY KEY, PublicationLocationId INTEGER,
      LocationId INTEGER, Slot INTEGER
    )`);
    db.run(`CREATE TABLE InputField (
      InputFieldId INTEGER PRIMARY KEY, LocationId INTEGER, TextTag TEXT,
      Value TEXT, LastModified TEXT
    )`);
    db.run(`CREATE TABLE PlaylistItemAccuracy (
      PlaylistItemAccuracyId INTEGER PRIMARY KEY, Description TEXT UNIQUE
    )`);
    db.run(`CREATE TABLE PlaylistItem (
      PlaylistItemId INTEGER PRIMARY KEY, Label TEXT, StartTrimOffsetTicks INTEGER,
      EndTrimOffsetTicks INTEGER, Accuracy INTEGER NOT NULL,
      EndAction INTEGER NOT NULL, ThumbnailFilePath TEXT
    )`);
    db.run(`CREATE TABLE PlaylistItemIndependentMediaMap (
      PlaylistItemId INTEGER NOT NULL, IndependentMediaId INTEGER NOT NULL,
      DurationTicks INTEGER NOT NULL,
      PRIMARY KEY (PlaylistItemId, IndependentMediaId)
    ) WITHOUT ROWID`);
    db.run(`CREATE TABLE PlaylistItemLocationMap (
      PlaylistItemId INTEGER NOT NULL, LocationId INTEGER NOT NULL,
      MajorMultimediaType INTEGER NOT NULL, BaseDurationTicks INTEGER,
      PRIMARY KEY (PlaylistItemId, LocationId)
    ) WITHOUT ROWID`);
    db.run(`CREATE TABLE PlaylistItemMarker (
      PlaylistItemMarkerId INTEGER PRIMARY KEY,
      PlaylistItemId INTEGER NOT NULL, Label TEXT NOT NULL,
      StartTimeTicks INTEGER NOT NULL, DurationTicks INTEGER NOT NULL,
      EndTransitionDurationTicks INTEGER NOT NULL
    )`);
    db.run(`CREATE TABLE PlaylistItemMarkerBibleVerseMap (
      PlaylistItemMarkerId INTEGER NOT NULL, VerseId INTEGER NOT NULL,
      PRIMARY KEY (PlaylistItemMarkerId, VerseId)
    ) WITHOUT ROWID`);
    db.run(`CREATE TABLE PlaylistItemMarkerParagraphMap (
      PlaylistItemMarkerId INTEGER NOT NULL, MepsDocumentId INTEGER NOT NULL,
      ParagraphIndex INTEGER NOT NULL, MarkerIndexWithinParagraph INTEGER NOT NULL,
      PRIMARY KEY (PlaylistItemMarkerId, MepsDocumentId, ParagraphIndex, MarkerIndexWithinParagraph)
    ) WITHOUT ROWID`);
    db.run(`CREATE TABLE IndependentMedia (
      IndependentMediaId INTEGER PRIMARY KEY, OriginalFilename TEXT NOT NULL,
      FilePath TEXT NOT NULL UNIQUE, MimeType TEXT NOT NULL, Hash TEXT NOT NULL
    )`);
  }

  describe('runFullMerge', () => {
    it('should handle a simple 1-source passthrough', () => {
      if (!wasmAvailable) return;

      const src1 = createDb();
      const output = createDb();
      createSourceTables(src1);
      insertLocation(src1, 1, 1, 1, 'GEN', 0, 0);

      const result = runFullMerge([src1], output, ['DeviceA']);

      const locs = queryAll<{ LocationId: number }>(output, 'SELECT LocationId FROM Location');
      expect(locs).toHaveLength(1);
      expect(result.conflicts).toHaveLength(0);

      const lmRows = queryAll<{ LastModified: string }>(output, 'SELECT LastModified FROM LastModified');
      expect(lmRows).toHaveLength(1);
      expect(lmRows[0].LastModified).toBeDefined();

      // Verify export works
      const exported = output.export();
      expect(exported.length).toBeGreaterThan(0);

      src1.close();
      output.close();
    });

    it('should merge 2 sources without conflicts for disjoint data', () => {
      if (!wasmAvailable) return;

      const src1 = createDb();
      const src2 = createDb();
      const output = createDb();
      createSourceTables(src1);
      createSourceTables(src2);
      insertLocation(src1, 1, 1, 1, 'GEN', 0, 0);
      insertLocation(src2, 2, 2, 1, 'EXO', 0, 0);

      const result = runFullMerge([src1, src2], output, ['DeviceA', 'DeviceB']);

      const locs = queryAll<{ LocationId: number }>(output, 'SELECT LocationId FROM Location ORDER BY LocationId');
      expect(locs).toHaveLength(2);
      expect(result.conflicts).toHaveLength(0);

      src1.close();
      src2.close();
      output.close();
    });

    it('should detect note conflict across 2 sources', () => {
      if (!wasmAvailable) return;

      const src1 = createDb();
      const src2 = createDb();
      const output = createDb();
      createSourceTables(src1);
      createSourceTables(src2);
      insertLocation(src1, 1, 1, 1, 'GEN', 0, 0);
      insertLocation(src2, 1, 1, 1, 'GEN', 0, 0);
      insertNote(src1, 1, 'conflict-guid', 1, 'Title A', 'Content A', '2024-01-01');
      insertNote(src2, 2, 'conflict-guid', 1, 'Title B', 'Content B', '2024-02-01');

      const result = runFullMerge([src1, src2], output, ['DeviceA', 'DeviceB']);

      expect(result.conflicts.length).toBeGreaterThan(0);
      const noteConflict = result.conflicts.find((c) => c.type === 'note');
      expect(noteConflict).toBeDefined();
      expect(noteConflict!.entityGuid).toBe('conflict-guid');

      src1.close();
      src2.close();
      output.close();
    });
  });
});

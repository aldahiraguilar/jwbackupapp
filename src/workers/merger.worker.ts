/// <reference lib="webworker" />

import initSqlJs, { type SqlJsStatic, type Database } from 'sql.js';
import type { WorkerInputMessage, WorkerOutputMessage, Conflict } from '../app/core/models';
import {
  createOutputSchema,
  mergeLocations,
  mergeTags,
  mergeUserMarks,
  mergeBlockRanges,
  mergeNotes,
  mergeTagMaps,
  mergeBookmarks,
  mergeInputFields,
  mergePlaylists,
  setLastModifiedNow,
  createEmptyIdTranslationMap,
  type IdTranslationMap,
} from '../app/core/services/merge-engine';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const ctx = self as any;

let sqlReady: Promise<SqlJsStatic> | null = null;
/** Kept alive across messages for applyResolutions. */
let outputDb: Database | null = null;
let sqlInstance: SqlJsStatic | null = null;

function getSql(): Promise<SqlJsStatic> {
  if (!sqlReady) {
    sqlReady = initSqlJs({
      locateFile: (file: string) => `${self.location.origin}/${file}`,
    });
  }
  return sqlReady;
}

function postMsg(msg: WorkerOutputMessage): void {
  ctx.postMessage(msg);
}

ctx.onmessage = async (event: MessageEvent<WorkerInputMessage>): Promise<void> => {
  const msg = event.data;

  if (msg.type === 'APPLY_RESOLUTIONS') {
    await handleApplyResolutions(msg.payload.resolvedConflicts);
    return;
  }

  if (msg.type !== 'START_MERGE') {
    postMsg({ type: 'ERROR', payload: { message: `Unknown message type: ${(msg as any).type}` } });
    return;
  }

  try {
    const { backupFiles, locateFileBase } = msg.payload;

    if (!backupFiles || backupFiles.length === 0) {
      postMsg({ type: 'ERROR', payload: { message: 'No backup files provided for merge' } });
      return;
    }

    // Initialize sql.js — use locateFileBase if provided (for GitHub Pages deploy)
    postMsg({ type: 'PROGRESS', payload: { percent: 0, step: 'Initializing SQL engine' } });
    if (!sqlReady) {
      const base = locateFileBase ?? self.location.origin + '/';
      sqlReady = initSqlJs({
        locateFile: (file: string) => `${base}${file}`,
      });
    }
    const SQL = await getSql();
    sqlInstance = SQL;

    // Sort backup files by priority (lower number = higher precedence)
    const sorted = [...backupFiles].sort((a, b) => a.priority - b.priority);

    const totalSteps = 12;
    let currentStep = 0;

    function progress(step: string): void {
      currentStep++;
      const percent = Math.round((currentStep / totalSteps) * 100);
      postMsg({
        type: 'PROGRESS',
        payload: { percent, step },
      });
    }

    // Load source databases
    const sourceDbs: Database[] = [];
    const deviceNames: string[] = [];
    for (const file of sorted) {
      const db = new SQL.Database(file.dbBytes.slice(0));
      sourceDbs.push(db);
      deviceNames.push(file.manifest?.userDataBackup?.deviceName ?? 'Unknown');
    }

    // Create output database
    outputDb = new SQL.Database();
    createOutputSchema(outputDb);
    progress('Schema created');

    // Tier 0 — Location
    progress('Merging locations');
    const locationMaps = mergeLocations(sourceDbs, outputDb);

    // Tier 0 — Tag
    progress('Merging tags');
    const tagMaps = mergeTags(sourceDbs, outputDb);

    // Tier 1 — UserMark
    progress('Merging user marks');
    const userMarkResult = mergeUserMarks(sourceDbs, outputDb, locationMaps, deviceNames);

    // Tier 2 — BlockRange
    progress('Merging block ranges');
    mergeBlockRanges(sourceDbs, outputDb, userMarkResult.maps);

    // Tier 3 — Note
    progress('Merging notes');
    const noteResult = mergeNotes(sourceDbs, outputDb, locationMaps, userMarkResult.maps, deviceNames);

    // Tier 4 — TagMap
    progress('Merging tag maps');
    mergeTagMaps(sourceDbs, outputDb, tagMaps, locationMaps, noteResult.maps);

    // Tier 5 — Bookmark
    progress('Merging bookmarks');
    const bookmarkResult = mergeBookmarks(sourceDbs, outputDb, locationMaps, deviceNames);

    // Tier 6 — InputField
    progress('Merging input fields');
    mergeInputFields(sourceDbs, outputDb, locationMaps);

    // Playlists
    progress('Merging playlists');
    const allMaps: IdTranslationMap[] = locationMaps.map((locMap, idx) => {
      const combined = createEmptyIdTranslationMap();
      combined.location = locMap.location;
      combined.tag = tagMaps[idx].tag;
      combined.userMark = userMarkResult.maps[idx].userMark;
      combined.note = noteResult.maps[idx].note;
      combined.bookmark = bookmarkResult.maps[idx].bookmark;
      return combined;
    });
    mergePlaylists(sourceDbs, outputDb, allMaps);

    // LastModified
    setLastModifiedNow(outputDb);
    progress('Finalizing');

    // Calculate stats
    const allConflicts: Conflict[] = [
      ...userMarkResult.conflicts,
      ...noteResult.conflicts,
      ...bookmarkResult.conflicts,
    ];

    const stats = {
      notesTotal: countRows(outputDb, 'Note'),
      notesMerged: countRows(outputDb, 'Note') - noteResult.conflicts.length,
      notesConflicted: noteResult.conflicts.length,
      userMarksTotal: countRows(outputDb, 'UserMark'),
      userMarksMerged: countRows(outputDb, 'UserMark') - userMarkResult.conflicts.length,
      userMarksConflicted: userMarkResult.conflicts.length,
      bookmarksTotal: countRows(outputDb, 'Bookmark'),
      bookmarksMerged: countRows(outputDb, 'Bookmark') - bookmarkResult.conflicts.length,
      bookmarksConflicted: bookmarkResult.conflicts.length,
      locationsTotal: countRows(outputDb, 'Location'),
      tagsTotal: countRows(outputDb, 'Tag'),
      playlistItemsTotal: countRows(outputDb, 'PlaylistItem'),
    };

    // Export a snapshot — outputDb stays alive for applyResolutions
    const mergedDbBytes = outputDb.export();

    // Close source DBs only
    for (const db of sourceDbs) {
      try { db.close(); } catch { /* ignore */ }
    }

    postMsg({
      type: 'COMPLETE',
      payload: {
        mergedDbBytes,
        conflicts: allConflicts,
        stats,
        completedAt: new Date().toISOString(),
      },
    });
  } catch (err) {
    cleanupOutputDb();
    const message = err instanceof Error ? err.message : String(err);
    postMsg({ type: 'ERROR', payload: { message } });
  }
};

/** Apply user-resolved conflict choices to the output DB and return updated bytes. */
async function handleApplyResolutions(resolvedConflicts: Conflict[]): Promise<void> {
  try {
    if (!outputDb) {
      throw new Error('No merged database available. Start a merge first.');
    }

    outputDb.run('BEGIN TRANSACTION');
    try {
      for (const conflict of resolvedConflicts) {
        if (conflict.resolvedVersionIndex === null) continue;
        const version = conflict.versions[conflict.resolvedVersionIndex];
        if (!version) continue;

        switch (conflict.type) {
          case 'note':
            outputDb!.run(
              `UPDATE Note SET Title = ?, Content = ?, LastModified = ? WHERE Guid = ?`,
              [
                (version.data['Title'] as string) ?? null,
                (version.data['Content'] as string) ?? null,
                (version.data['LastModified'] as string) ?? null,
                conflict.entityGuid,
              ],
            );
            break;

          case 'usermark':
            outputDb!.run(
              `UPDATE UserMark SET ColorIndex = ?, StyleIndex = ? WHERE UserMarkGuid = ?`,
              [
                (version.data['ColorIndex'] as number) ?? null,
                (version.data['StyleIndex'] as number) ?? null,
                conflict.entityGuid,
              ],
            );
            break;

          case 'bookmark': {
            // For bookmark slot collisions, update LocationId on the existing row
            const locationId = version.data['LocationId'] as number | undefined;
            if (locationId != null) {
              const bookmarkId = version.data['BookmarkId'] as number | undefined;
              if (bookmarkId != null) {
                outputDb!.run(
                  `UPDATE Bookmark SET LocationId = ? WHERE BookmarkId = ?`,
                  [locationId, bookmarkId],
                );
              }
            }
            break;
          }
        }
      }
      outputDb.run('COMMIT');
    } catch (e) {
      outputDb.run('ROLLBACK');
      throw e;
    }

    // Export updated bytes
    const updatedBytes = outputDb.export();
    cleanupOutputDb();

    postMsg({
      type: 'APPLY_COMPLETE',
      payload: { mergedDbBytes: updatedBytes },
    });
  } catch (err) {
    cleanupOutputDb();
    const message = err instanceof Error ? err.message : String(err);
    postMsg({ type: 'ERROR', payload: { message } });
  }
}

function cleanupOutputDb(): void {
  if (outputDb) {
    try { outputDb.close(); } catch { /* ignore */ }
    outputDb = null;
  }
}

function countRows(db: Database, tableName: string): number {
  try {
    const stmt = db.prepare(`SELECT COUNT(*) AS cnt FROM "${tableName}"`);
    stmt.step();
    const row = stmt.getAsObject() as { cnt: number };
    stmt.free();
    return row.cnt;
  } catch {
    return 0;
  }
}

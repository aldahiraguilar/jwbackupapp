import { Injectable } from '@angular/core';
import { Observable, Subscriber } from 'rxjs';
import type { BackupFile, Conflict, WorkerInputMessage, WorkerOutputMessage } from '../models';

export type { WorkerOutputMessage, WorkerInputMessage };

/**
 * Service that manages a Web Worker for the merge process.
 *
 * Lifecycle: `startMerge()` creates the worker and keeps it alive after
 * completion so `applyResolutions()` can be called later. The worker
 * is terminated only on error or after `applyResolutions()` finishes.
 * Call `terminateWorker()` to force-kill if needed (e.g. user resets).
 */
@Injectable({ providedIn: 'root' })
export class MergerWorkerService {
  private worker: Worker | null = null;

  /**
   * Starts the merge process for the given backup files.
   *
   * The worker stays alive after completion so `applyResolutions()`
   * can be called later.
   *
   * @param backupFiles - Array of parsed backup files with priority set.
   * @returns Observable emitting PROGRESS, then COMPLETE or ERROR.
   */
  startMerge(backupFiles: BackupFile[]): Observable<WorkerOutputMessage> {
    return new Observable<WorkerOutputMessage>((subscriber: Subscriber<WorkerOutputMessage>) => {
      // Terminate any previous worker before creating a new one
      this.terminateWorker();

      try {
        this.worker = new Worker(
          new URL('../../../workers/merger.worker.ts', import.meta.url),
          { type: 'module' }
        );
      } catch (err) {
        subscriber.error(
          new Error(`Failed to create merge worker: ${err instanceof Error ? err.message : String(err)}`)
        );
        return;
      }

      const handleMessage = (event: MessageEvent<WorkerOutputMessage>) => {
        const msg = event.data;

        if (msg.type === 'ERROR') {
          subscriber.error(new Error(msg.payload.message));
          this.terminateWorker();
        } else if (msg.type === 'COMPLETE') {
          subscriber.next(msg);
          subscriber.complete();
          // Worker stays alive for applyResolutions
        } else {
          // PROGRESS — emit without completing
          subscriber.next(msg);
        }
      };

      const handleError = (event: ErrorEvent) => {
        subscriber.error(new Error(`Worker error: ${event.message}`));
        this.terminateWorker();
      };

      this.worker.addEventListener('message', handleMessage);
      this.worker.addEventListener('error', handleError);

      // Derive base URI for WASM locateFile (covers GitHub Pages with base-href)
      const baseHref = document.baseURI.endsWith('/')
        ? document.baseURI
        : document.baseURI + '/';

      // Send start message
      const inputMsg: WorkerInputMessage = {
        type: 'START_MERGE',
        payload: {
          backupFiles: backupFiles.map((bf) => ({
            dbBytes: bf.dbBytes,
            manifest: bf.manifest,
            priority: bf.priority,
          })),
          locateFileBase: baseHref,
        },
      };
      this.worker.postMessage(inputMsg);

      // Teardown — only cleanup listeners, never kill the worker here.
      // The worker lifecycle is managed by the service.
      return () => {
        if (this.worker) {
          this.worker.removeEventListener('message', handleMessage);
          this.worker.removeEventListener('error', handleError);
        }
      };
    });
  }

  /**
   * Applies user-resolved conflict choices to the merged DB.
   *
   * Must be called AFTER `startMerge()` completes, and only once.
   * The worker is terminated after the result is delivered.
   *
   * @param resolvedConflicts - Full conflict objects with resolvedVersionIndex set.
   * @returns Observable emitting `{ mergedDbBytes: Uint8Array }` or ERROR.
   */
  applyResolutions(
    resolvedConflicts: Conflict[],
  ): Observable<{ mergedDbBytes: Uint8Array }> {
    return new Observable<{ mergedDbBytes: Uint8Array }>(
      (subscriber: Subscriber<{ mergedDbBytes: Uint8Array }>) => {
        if (!this.worker) {
          subscriber.error(new Error('No merge worker available. Start a merge first.'));
          return;
        }

        const handleMessage = (event: MessageEvent<WorkerOutputMessage>) => {
          const msg = event.data;

          if (msg.type === 'APPLY_COMPLETE') {
            subscriber.next(msg.payload);
            subscriber.complete();
            this.terminateWorker();
          } else if (msg.type === 'ERROR') {
            subscriber.error(new Error(msg.payload.message));
            this.terminateWorker();
          }
        };

        const handleError = (event: ErrorEvent) => {
          subscriber.error(new Error(`Worker error: ${event.message}`));
          this.terminateWorker();
        };

        this.worker.addEventListener('message', handleMessage);
        this.worker.addEventListener('error', handleError);

        this.worker.postMessage({
          type: 'APPLY_RESOLUTIONS',
          payload: { resolvedConflicts },
        } satisfies WorkerInputMessage);

        return () => {
          this.terminateWorker();
        };
      },
    );
  }

  /** Checks if a worker is currently alive. */
  get hasWorker(): boolean {
    return this.worker !== null;
  }

  /**
   * Terminates the worker if it exists.
   */
  terminateWorker(): void {
    if (this.worker) {
      try {
        this.worker.terminate();
      } catch {
        /* ignore */
      }
      this.worker = null;
    }
  }
}

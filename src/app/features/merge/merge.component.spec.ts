import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { MergeComponent } from './merge.component';
import { AppStateService } from '../../core/state/app-state.service';
import { MergerWorkerService } from '../../core/services/merger-worker.service';
import type { WorkerOutputMessage } from '../../core/models';

function createMockBackupFile(deviceName: string, id: string) {
  return {
    id,
    file: new File([], `${deviceName}.jwlibrary`),
    manifest: {
      name: 'userData.db',
      creationDate: '2024-01-01T00:00:00.000Z',
      version: 1,
      type: 'backup',
      userDataBackup: {
        lastModifiedDate: '2024-01-01T00:00:00.000Z',
        deviceName,
        databaseName: 'userData.db',
        hash: 'abc',
        schemaVersion: 16,
      },
    },
    dbBytes: new Uint8Array(),
    priority: 0,
  };
}

describe('MergeComponent', () => {
  let fixture: ComponentFixture<MergeComponent>;
  let component: MergeComponent;
  let appState: AppStateService;
  let mockWorker: Pick<MergerWorkerService, 'startMerge' | 'terminateWorker'>;

  beforeEach(async () => {
    // Create a mock worker that returns a never-completing Observable
    // so the component doesn't immediately error or complete.
    const progress$ = of<WorkerOutputMessage>({
      type: 'PROGRESS',
      payload: { percent: 50, step: 'Processing notes…' },
    });
    mockWorker = {
      startMerge: () => progress$,
      terminateWorker: () => {},
    };

    await TestBed.configureTestingModule({
      imports: [MergeComponent],
      providers: [
        provideRouter([]),
        AppStateService,
        { provide: MergerWorkerService, useValue: mockWorker },
      ],
    }).compileComponents();

    appState = TestBed.inject(AppStateService);
    appState.addDevice(createMockBackupFile('Phone', 'd1'));

    fixture = TestBed.createComponent(MergeComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('shows preparing message when no progress yet', () => {
    // The mock emits synchronously so progress is already set.
    // Reset progress to simulate the initial state.
    appState.setMergeProgress(null);
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('Preparing merge');
  });

  it('shows progress bar and phase when progress is set', () => {
    appState.setMergeProgress({
      phase: 'Processing notes…',
      percent: 42,
      currentDevice: '',
    });
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('Processing notes…');
    expect(el.querySelector('.progress-bar-fill')).not.toBeNull();
  });

  it('shows error message from state', () => {
    appState.setError('Merge failed');
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('Merge failed');
    // Verify it renders via notification-banner
    expect(el.querySelector('.notification-banner--error')).not.toBeNull();
  });

  it('shows current device when provided', () => {
    appState.setMergeProgress({
      phase: 'Merging bookmarks…',
      percent: 75,
      currentDevice: 'MyPhone',
    });
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('MyPhone');
  });
});

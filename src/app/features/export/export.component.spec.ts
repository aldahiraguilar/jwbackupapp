import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { ExportComponent } from './export.component';
import { AppStateService } from '../../core/state/app-state.service';
import { BackupExporterService } from '../../core/services/backup-exporter.service';
import { ToastService } from '../../shared/toast/toast.service';
import type { MergeResult } from '../../core/models';

function createMockMergeResult(): MergeResult {
  return {
    mergedDbBytes: new Uint8Array([1, 2, 3]),
    conflicts: [],
    stats: {
      notesTotal: 10,
      notesMerged: 8,
      notesConflicted: 2,
      userMarksTotal: 15,
      userMarksMerged: 15,
      userMarksConflicted: 0,
      bookmarksTotal: 5,
      bookmarksMerged: 4,
      bookmarksConflicted: 1,
      locationsTotal: 30,
      tagsTotal: 12,
      playlistItemsTotal: 0,
    },
    completedAt: new Date().toISOString(),
  };
}

function createMockBackupFile(deviceName = 'Phone') {
  return {
    id: crypto.randomUUID(),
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
    priority: 1,
  };
}

describe('ExportComponent', () => {
  let fixture: ComponentFixture<ExportComponent>;
  let component: ExportComponent;
  let appState: AppStateService;
  let mockExporter: { exportBackup: ReturnType<typeof vi.fn> };

  beforeEach(async () => {
    mockExporter = { exportBackup: vi.fn() };

    await TestBed.configureTestingModule({
      imports: [ExportComponent],
      providers: [
        provideRouter([]),
        AppStateService,
        ToastService,
        { provide: BackupExporterService, useValue: mockExporter },
      ],
    }).compileComponents();

    appState = TestBed.inject(AppStateService);
    appState.setMergeResult(createMockMergeResult());
    appState.addDevice(createMockBackupFile('Phone'));

    fixture = TestBed.createComponent(ExportComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('shows correct stats', () => {
    const el = fixture.nativeElement as HTMLElement;

    const statValues = el.querySelectorAll('.stat-value');
    const texts = Array.from(statValues).map(s => s.textContent!.trim());
    expect(texts).toContain('8'); // notes
    expect(texts).toContain('15'); // userMarks
    expect(texts).toContain('4'); // bookmarks
    expect(texts).toContain('1'); // devices (only Phone added in beforeEach)
  });

  it('shows device count', () => {
    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('Devices Merged');
  });

  it('download triggers blob URL and exporter call', async () => {
    mockExporter.exportBackup.mockResolvedValue(new Blob(['test']));

    const createSpy = vi
      .spyOn(URL, 'createObjectURL')
      .mockReturnValue('blob:mock');
    const revokeSpy = vi
      .spyOn(URL, 'revokeObjectURL')
      .mockImplementation(() => {});

    await component.onDownload();

    expect(mockExporter.exportBackup).toHaveBeenCalledWith(
      new Uint8Array([1, 2, 3]),
      expect.any(Object),
    );
    expect(createSpy).toHaveBeenCalled();
    expect(component.downloadState()).toBe('success');

    createSpy.mockRestore();
    revokeSpy.mockRestore();
  });

  it('shows success message after download', async () => {
    mockExporter.exportBackup.mockResolvedValue(new Blob(['test']));
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:mock');
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});

    await component.onDownload();
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('Download started successfully');
  });

  it('shows export error banner on failure', async () => {
    mockExporter.exportBackup.mockRejectedValue(new Error('Export failed'));

    await component.onDownload();
    fixture.detectChanges();

    expect(component.exportError()).toBe('Export failed');
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('.notification-banner--error')).not.toBeNull();
  });

  it('Start Over resets state and navigates', () => {
    const resetSpy = vi.spyOn(appState, 'reset');

    component.onStartOver();

    expect(resetSpy).toHaveBeenCalled();
  });
});

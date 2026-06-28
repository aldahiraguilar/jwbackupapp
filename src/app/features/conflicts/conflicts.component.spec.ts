import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { ConflictsComponent } from './conflicts.component';
import { AppStateService } from '../../core/state/app-state.service';
import type { Conflict, MergeResult } from '../../core/models';

function createMockMergeResult(
  conflicts: Conflict[],
): MergeResult {
  return {
    mergedDbBytes: new Uint8Array([1, 2, 3]),
    conflicts,
    stats: {
      notesTotal: 5,
      notesMerged: 3,
      notesConflicted: conflicts.filter(c => c.type === 'note').length,
      userMarksTotal: 10,
      userMarksMerged: 10,
      userMarksConflicted: 0,
      bookmarksTotal: 3,
      bookmarksMerged: 2,
      bookmarksConflicted: conflicts.filter(c => c.type === 'bookmark').length,
      locationsTotal: 20,
      tagsTotal: 8,
      playlistItemsTotal: 0,
    },
    completedAt: new Date().toISOString(),
  };
}

function createConflict(id: string, type: Conflict['type'] = 'note'): Conflict {
  return {
    id,
    type,
    entityGuid: `guid-${id}`,
    versions: [
      {
        sourceDeviceId: 'd1',
        sourceDeviceName: 'Phone',
        data: { Title: 'Note A', Content: 'Content from phone' },
        lastModified: '2024-01-01T00:00:00.000Z',
      },
      {
        sourceDeviceId: 'd2',
        sourceDeviceName: 'Tablet',
        data: { Title: 'Note A', Content: 'Content from tablet' },
        lastModified: '2024-01-02T00:00:00.000Z',
      },
    ],
    resolvedVersionIndex: null,
  };
}

describe('ConflictsComponent', () => {
  let fixture: ComponentFixture<ConflictsComponent>;
  let component: ConflictsComponent;
  let appState: AppStateService;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ConflictsComponent],
      providers: [provideRouter([]), AppStateService],
    }).compileComponents();

    appState = TestBed.inject(AppStateService);
    fixture = TestBed.createComponent(ConflictsComponent);
    component = fixture.componentInstance;
  });

  it('should create', () => {
    appState.setMergeResult(createMockMergeResult([createConflict('c1')]));
    fixture.detectChanges();
    expect(component).toBeTruthy();
  });

  it('shows correct conflict count', () => {
    const conflicts = [createConflict('c1'), createConflict('c2')];
    appState.setMergeResult(createMockMergeResult(conflicts));
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('2 remaining');
  });

  it('shows resolved count', () => {
    const c1 = createConflict('c1');
    const c2 = createConflict('c2');
    c2.resolvedVersionIndex = 0;
    appState.setMergeResult(createMockMergeResult([c1, c2]));
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    // 1 of 2 resolved
    expect(el.textContent).toContain('1 of 2');
  });

  it('selecting a version calls resolveConflict on the service', () => {
    appState.setMergeResult(createMockMergeResult([createConflict('c1')]));
    fixture.detectChanges();

    component.onResolved({ conflictId: 'c1', versionIndex: 1 });

    expect(
      appState.mergeResult()!.conflicts[0].resolvedVersionIndex,
    ).toBe(1);
  });

  it('Continue button is disabled when conflicts are unresolved', () => {
    appState.setMergeResult(createMockMergeResult([createConflict('c1')]));
    fixture.detectChanges();

    const btns = (fixture.nativeElement as HTMLElement).querySelectorAll(
      '.actions .btn',
    );
    const continueBtn = btns[1] as HTMLButtonElement;
    expect(continueBtn.disabled).toBe(true);
  });

  it('Continue button is enabled when all conflicts are resolved', () => {
    const c1 = createConflict('c1');
    c1.resolvedVersionIndex = 0;
    appState.setMergeResult(createMockMergeResult([c1]));
    fixture.detectChanges();

    const btns = (fixture.nativeElement as HTMLElement).querySelectorAll(
      '.actions .btn',
    );
    const continueBtn = btns[1] as HTMLButtonElement;
    expect(continueBtn.disabled).toBe(false);
  });

  it('Back to Upload resets state', () => {
    appState.setMergeResult(createMockMergeResult([createConflict('c1')]));
    fixture.detectChanges();

    const resetSpy = vi.spyOn(appState, 'reset');

    const btns = (fixture.nativeElement as HTMLElement).querySelectorAll(
      '.actions .btn',
    );
    const backBtn = btns[0] as HTMLButtonElement;
    backBtn.click();

    expect(resetSpy).toHaveBeenCalled();
  });
});

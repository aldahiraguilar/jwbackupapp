import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { ConflictCardComponent } from './conflict-card.component';
import type { Conflict } from '../../../core/models';

function createMockConflict(overrides?: Partial<Conflict>): Conflict {
  return {
    id: 'c1',
    type: 'note',
    entityGuid: 'abc-123-def',
    versions: [
      {
        sourceDeviceId: 'd1',
        sourceDeviceName: 'Phone',
        data: {
          Title: 'Meeting Notes',
          Content: 'Discuss Q1 roadmap and team assignments for the project',
        },
        lastModified: '2024-06-01T10:00:00.000Z',
      },
      {
        sourceDeviceId: 'd2',
        sourceDeviceName: 'Tablet',
        data: {
          Title: 'Meeting Notes',
          Content: 'Discuss Q1 roadmap — different version on tablet',
        },
        lastModified: '2024-06-02T14:30:00.000Z',
      },
    ],
    resolvedVersionIndex: null,
    ...overrides,
  };
}

describe('ConflictCardComponent', () => {
  let fixture: ComponentFixture<ConflictCardComponent>;
  let component: ConflictCardComponent;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ConflictCardComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(ConflictCardComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('conflict', createMockConflict());
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('shows the entity GUID', () => {
    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('abc-123-def');
  });

  it('shows the type badge', () => {
    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('NOTE');
  });

  it('shows both device names', () => {
    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('Phone');
    expect(el.textContent).toContain('Tablet');
  });

  it('shows content preview for note type', () => {
    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('Meeting Notes');
    expect(el.textContent).toContain('Discuss Q1 roadmap');
  });

  it('emits resolved output when a version is selected', () => {
    const spy = vi.fn();
    component.resolved.subscribe(spy);

    component.selectVersion(0);

    expect(spy).toHaveBeenCalledWith({ conflictId: 'c1', versionIndex: 0 });
  });

  it('does not emit when the same version is re-selected', () => {
    const conflict = createMockConflict({ resolvedVersionIndex: 0 });
    fixture.componentRef.setInput('conflict', conflict);
    fixture.detectChanges();

    const spy = vi.fn();
    component.resolved.subscribe(spy);

    component.selectVersion(0);

    expect(spy).not.toHaveBeenCalled();
  });

  it('shows usermark preview correctly', () => {
    const usermarkConflict = createMockConflict({
      type: 'usermark',
      versions: [
        {
          sourceDeviceId: 'd1',
          sourceDeviceName: 'Phone',
          data: { ColorIndex: 3, StyleIndex: 1 },
          lastModified: '2024-01-01T00:00:00.000Z',
        },
        {
          sourceDeviceId: 'd2',
          sourceDeviceName: 'Tablet',
          data: { ColorIndex: 5, StyleIndex: 2 },
          lastModified: '2024-01-01T00:00:00.000Z',
        },
      ],
    });
    fixture.componentRef.setInput('conflict', usermarkConflict);
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('ColorIndex: 3');
    expect(el.textContent).toContain('USERMARK');
  });

  it('shows bookmark preview correctly', () => {
    const bookmarkConflict = createMockConflict({
      type: 'bookmark',
      versions: [
        {
          sourceDeviceId: 'd1',
          sourceDeviceName: 'Phone',
          data: { Slot: 1, Title: 'Chapter 1' },
          lastModified: '2024-01-01T00:00:00.000Z',
        },
        {
          sourceDeviceId: 'd2',
          sourceDeviceName: 'Tablet',
          data: { Slot: 1, Title: 'Chapter 1 — Revised' },
          lastModified: '2024-01-01T00:00:00.000Z',
        },
      ],
    });
    fixture.componentRef.setInput('conflict', bookmarkConflict);
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('Slot 1');
    expect(el.textContent).toContain('BOOKMARK');
  });
});

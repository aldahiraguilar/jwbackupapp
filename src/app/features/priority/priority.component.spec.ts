import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { PriorityComponent } from './priority.component';
import { AppStateService } from '../../core/state/app-state.service';

let _mockIdx = 0;

function addMockDevice(
  appState: AppStateService,
  deviceName: string,
  id: string,
) {
  appState.addDevice({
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
        hash: `uniq-hash-${++_mockIdx}`,
        schemaVersion: 16,
      },
    },
    dbBytes: new Uint8Array(),
    priority: 0,
  });
}

describe('PriorityComponent', () => {
  let fixture: ComponentFixture<PriorityComponent>;
  let component: PriorityComponent;
  let appState: AppStateService;
  let router: Router;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [PriorityComponent],
      providers: [provideRouter([]), AppStateService],
    }).compileComponents();

    fixture = TestBed.createComponent(PriorityComponent);
    component = fixture.componentInstance;
    appState = TestBed.inject(AppStateService);
    router = TestBed.inject(Router);
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('displays devices in order', () => {
    addMockDevice(appState, 'Phone', 'd1');
    addMockDevice(appState, 'Tablet', 'd2');
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('Phone');
    expect(el.textContent).toContain('Tablet');
  });

  it('shows priority badges', () => {
    addMockDevice(appState, 'Phone', 'd1');
    addMockDevice(appState, 'Tablet', 'd2');
    fixture.detectChanges();

    const badges = (fixture.nativeElement as HTMLElement).querySelectorAll(
      '.priority-badge',
    );
    expect(badges.length).toBe(2);
    expect(badges[0].textContent?.trim()).toBe('1');
    expect(badges[1].textContent?.trim()).toBe('2');
  });

  it('moves a device up when UP is clicked', () => {
    addMockDevice(appState, 'Device A', 'd1');
    addMockDevice(appState, 'Device B', 'd2');
    fixture.detectChanges();

    // Device B is at index 1, click its UP button (first reorder button)
    const deviceItems = (fixture.nativeElement as HTMLElement).querySelectorAll(
      '.device-item',
    );
    const upBtns = deviceItems[1].querySelectorAll('.reorder-btn');
    (upBtns[0] as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(appState.devices()[0].deviceName).toBe('Device B');
    expect(appState.devices()[1].deviceName).toBe('Device A');
  });

  it('moves a device down when DOWN is clicked', () => {
    addMockDevice(appState, 'Device A', 'd1');
    addMockDevice(appState, 'Device B', 'd2');
    fixture.detectChanges();

    const deviceItems = (fixture.nativeElement as HTMLElement).querySelectorAll(
      '.device-item',
    );
    const downBtns = deviceItems[0].querySelectorAll('.reorder-btn');
    (downBtns[1] as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(appState.devices()[0].deviceName).toBe('Device B');
    expect(appState.devices()[1].deviceName).toBe('Device A');
  });

  it('disables UP button for first device', () => {
    addMockDevice(appState, 'Device A', 'd1');
    addMockDevice(appState, 'Device B', 'd2');
    fixture.detectChanges();

    const deviceItems = (fixture.nativeElement as HTMLElement).querySelectorAll(
      '.device-item',
    );
    const upBtn = deviceItems[0].querySelector(
      '.reorder-btn',
    ) as HTMLButtonElement;
    expect(upBtn.disabled).toBe(true);
  });

  it('disables DOWN button for last device', () => {
    addMockDevice(appState, 'Device A', 'd1');
    addMockDevice(appState, 'Device B', 'd2');
    fixture.detectChanges();

    const deviceItems = (fixture.nativeElement as HTMLElement).querySelectorAll(
      '.device-item',
    );
    const btns = deviceItems[1].querySelectorAll('.reorder-btn');
    const downBtn = btns[1] as HTMLButtonElement;
    expect(downBtn.disabled).toBe(true);
  });

  it('navigates to /upload on Back', () => {
    const navigateSpy = vi.spyOn(router, 'navigate');

    const btns = (fixture.nativeElement as HTMLElement).querySelectorAll(
      '.actions .btn',
    );
    const backBtn = btns[0] as HTMLButtonElement;
    backBtn.click();

    expect(navigateSpy).toHaveBeenCalledWith(['/upload']);
  });

  it('navigates to /merge on Start Merge', () => {
    const navigateSpy = vi.spyOn(router, 'navigate');

    const btns = (fixture.nativeElement as HTMLElement).querySelectorAll(
      '.actions .btn',
    );
    const startBtn = btns[1] as HTMLButtonElement;
    startBtn.click();

    expect(navigateSpy).toHaveBeenCalledWith(['/merge']);
  });
});

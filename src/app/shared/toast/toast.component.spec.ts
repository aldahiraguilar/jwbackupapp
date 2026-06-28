import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { ToastComponent } from './toast.component';
import { ToastService } from './toast.service';

describe('ToastComponent', () => {
  let fixture: ComponentFixture<ToastComponent>;
  let component: ToastComponent;
  let service: ToastService;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ToastComponent],
      providers: [ToastService],
    }).compileComponents();

    service = TestBed.inject(ToastService);
    fixture = TestBed.createComponent(ToastComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('renders no toasts when empty', () => {
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelectorAll('.toast').length).toBe(0);
  });

  it('renders toasts from service', () => {
    service.show('success', 'Operation completed');
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('Operation completed');
  });

  it('renders multiple toasts', () => {
    service.show('success', 'First');
    service.show('error', 'Second');
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelectorAll('.toast').length).toBe(2);
  });

  it('applies correct type class', () => {
    service.show('error', 'Something failed');
    fixture.detectChanges();

    const toast = fixture.nativeElement.querySelector('.toast') as HTMLElement;
    expect(toast.classList.contains('toast--error')).toBe(true);
  });

  it('sets role="alert" for error toasts', () => {
    service.show('error', 'Error!');
    fixture.detectChanges();

    const toast = fixture.nativeElement.querySelector('.toast') as HTMLElement;
    expect(toast.getAttribute('role')).toBe('alert');
  });

  it('sets role="status" for success toasts', () => {
    service.show('success', 'Success!');
    fixture.detectChanges();

    const toast = fixture.nativeElement.querySelector('.toast') as HTMLElement;
    expect(toast.getAttribute('role')).toBe('status');
  });

  it('dismiss button removes the toast', () => {
    service.show('info', 'Dismiss me');
    fixture.detectChanges();

    expect(service.toasts().length).toBe(1);

    const dismissBtn = fixture.nativeElement.querySelector('.toast__dismiss') as HTMLButtonElement;
    dismissBtn.click();
    fixture.detectChanges();

    expect(service.toasts().length).toBe(0);
  });
});

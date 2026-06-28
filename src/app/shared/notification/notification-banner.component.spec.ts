import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { NotificationBannerComponent } from './notification-banner.component';

describe('NotificationBannerComponent', () => {
  let fixture: ComponentFixture<NotificationBannerComponent>;
  let component: NotificationBannerComponent;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [NotificationBannerComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(NotificationBannerComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('message', 'Test message');
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('renders the message', () => {
    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('Test message');
  });

  it('defaults to error type', () => {
    const el = fixture.nativeElement as HTMLElement;
    const banner = el.firstElementChild as HTMLElement;
    expect(banner.classList.contains('notification-banner--error')).toBe(true);
  });

  it('applies the correct type class', () => {
    fixture.componentRef.setInput('type', 'warning');
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    const banner = el.firstElementChild as HTMLElement;
    expect(banner.classList.contains('notification-banner--warning')).toBe(true);
  });

  it('shows dismiss button when dismissible is true', () => {
    fixture.componentRef.setInput('dismissible', true);
    fixture.detectChanges();

    const btn = fixture.nativeElement.querySelector('.notification-banner__dismiss');
    expect(btn).not.toBeNull();
  });

  it('hides dismiss button when dismissible is false', () => {
    const btn = fixture.nativeElement.querySelector('.notification-banner__dismiss');
    expect(btn).toBeNull();
  });

  it('emits dismissed when dismiss button is clicked', () => {
    fixture.componentRef.setInput('dismissible', true);
    fixture.detectChanges();

    const spy = vi.fn();
    component.dismissed.subscribe(spy);

    const btn = fixture.nativeElement.querySelector('.notification-banner__dismiss') as HTMLButtonElement;
    btn.click();

    expect(spy).toHaveBeenCalled();
  });

  it('has role="alert"', () => {
    const el = fixture.nativeElement as HTMLElement;
    const banner = el.firstElementChild as HTMLElement;
    expect(banner.getAttribute('role')).toBe('alert');
  });
});

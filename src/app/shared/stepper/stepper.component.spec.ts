import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { StepperComponent, STEP_LABELS } from './stepper.component';

describe('StepperComponent', () => {
  function hasClass(el: Element, cls: string): boolean {
    return el.classList.contains(cls);
  }
  let fixture: ComponentFixture<StepperComponent>;
  let component: StepperComponent;

  function createWithStep(stepIndex: number) {
    fixture = TestBed.createComponent(StepperComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('stepIndex', stepIndex);
    fixture.detectChanges();
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [StepperComponent],
    }).compileComponents();
  });

  it('should create', () => {
    createWithStep(0);
    expect(component).toBeTruthy();
  });

  it('renders all 5 step labels', () => {
    createWithStep(0);
    const el = fixture.nativeElement as HTMLElement;
    for (const label of STEP_LABELS) {
      expect(el.textContent).toContain(label);
    }
  });

  it('sets aria-current="step" on the current step', () => {
    createWithStep(2);
    const steps = fixture.nativeElement.querySelectorAll('.stepper__step');
    expect(steps[0].getAttribute('aria-current')).toBeNull();
    expect(steps[1].getAttribute('aria-current')).toBeNull();
    expect(steps[2].getAttribute('aria-current')).toBe('step');
    expect(steps[3].getAttribute('aria-current')).toBeNull();
    expect(steps[4].getAttribute('aria-current')).toBeNull();
  });

  it('marks completed steps before current', () => {
    createWithStep(3);
    const steps = fixture.nativeElement.querySelectorAll('.stepper__step');
    expect(hasClass(steps[0], 'stepper__step--completed')).toBe(true);
    expect(hasClass(steps[1], 'stepper__step--completed')).toBe(true);
    expect(hasClass(steps[2], 'stepper__step--completed')).toBe(true);
    expect(hasClass(steps[3], 'stepper__step--current')).toBe(true);
    expect(hasClass(steps[4], 'stepper__step--completed')).toBe(false);
    expect(hasClass(steps[4], 'stepper__step--current')).toBe(false);
  });

  it('sets correct classes for step 0 (first step)', () => {
    createWithStep(0);
    const steps = fixture.nativeElement.querySelectorAll('.stepper__step');
    expect(hasClass(steps[0], 'stepper__step--current')).toBe(true);
    expect(hasClass(steps[1], 'stepper__step--completed')).toBe(false);
    expect(hasClass(steps[1], 'stepper__step--current')).toBe(false);
  });

  it('sets correct classes for step 4 (last step)', () => {
    createWithStep(4);
    const steps = fixture.nativeElement.querySelectorAll('.stepper__step');
    for (let i = 0; i < 4; i++) {
      expect(hasClass(steps[i], 'stepper__step--completed')).toBe(true);
    }
    expect(hasClass(steps[4], 'stepper__step--current')).toBe(true);
  });

  it('has nav with aria-label', () => {
    createWithStep(1);
    const nav = fixture.nativeElement.querySelector('nav');
    expect(nav).not.toBeNull();
    expect(nav.getAttribute('aria-label')).toBe('Workflow progress');
  });

  it('renders step numbers 1-5 for pending steps', () => {
    createWithStep(0);
    const numbers = fixture.nativeElement.querySelectorAll('.stepper__step-number');
    expect(numbers[0].textContent?.trim()).toBe('1');
    expect(numbers[1].textContent?.trim()).toBe('2');
    expect(numbers[2].textContent?.trim()).toBe('3');
    expect(numbers[3].textContent?.trim()).toBe('4');
    expect(numbers[4].textContent?.trim()).toBe('5');
  });

  it('shows checkmark for completed steps', () => {
    createWithStep(3);
    const numbers = fixture.nativeElement.querySelectorAll('.stepper__step-number');
    // First 3 steps should be completed — they show checkmark (✓)
    expect(numbers[0].textContent?.trim()).toBe('✓');
    expect(numbers[1].textContent?.trim()).toBe('✓');
    expect(numbers[2].textContent?.trim()).toBe('✓');
    // Current step shows number
    expect(numbers[3].textContent?.trim()).toBe('4');
  });
});

import { TestBed } from '@angular/core/testing';
import { ToastService } from './toast.service';

describe('ToastService', () => {
  let service: ToastService;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(ToastService);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  it('starts with empty toasts', () => {
    expect(service.toasts()).toEqual([]);
  });

  it('adds a toast on show()', () => {
    service.show('success', 'Files loaded');
    expect(service.toasts().length).toBe(1);
    expect(service.toasts()[0].message).toBe('Files loaded');
    expect(service.toasts()[0].type).toBe('success');
  });

  it('adds multiple toasts', () => {
    service.show('success', 'First');
    service.show('error', 'Second');
    expect(service.toasts().length).toBe(2);
  });

  it('dismisses a toast by id', () => {
    const id = service.show('info', 'Hello');
    expect(service.toasts().length).toBe(1);

    service.dismiss(id);
    expect(service.toasts()).toEqual([]);
  });

  it('auto-dismisses after the specified duration', async () => {
    service.show('success', 'Auto dismiss', 10);
    expect(service.toasts().length).toBe(1);

    // Wait for the timeout to fire
    await new Promise(resolve => setTimeout(resolve, 50));

    expect(service.toasts().length).toBe(0);
  });

  it('does not auto-dismiss when duration is 0', async () => {
    service.show('error', 'Persistent', 0);
    expect(service.toasts().length).toBe(1);

    // Wait a bit — toast should persist since duration is 0
    await new Promise(resolve => setTimeout(resolve, 50));

    expect(service.toasts().length).toBe(1);
  });

  it('clears all toasts', () => {
    service.show('success', 'A');
    service.show('warning', 'B');
    expect(service.toasts().length).toBe(2);

    service.clear();
    expect(service.toasts()).toEqual([]);
  });

  it('assigns unique ids', () => {
    const id1 = service.show('success', 'A');
    const id2 = service.show('error', 'B');
    expect(id1).not.toBe(id2);
  });

  it('only removes the targeted toast on dismiss', () => {
    const id1 = service.show('success', 'Keep');
    service.show('info', 'Remove');

    expect(service.toasts().length).toBe(2);
    service.dismiss(service.toasts()[1].id);
    expect(service.toasts().length).toBe(1);
    expect(service.toasts()[0].id).toBe(id1);
  });
});

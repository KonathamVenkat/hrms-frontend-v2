import { TestBed } from '@angular/core/testing';
import { HttpErrorResponse } from '@angular/common/http';
import { TranslateService, provideTranslateService } from '@ngx-translate/core';
import { Subject, of, throwError } from 'rxjs';

import { EmployeeExitDetails } from './employee-exit-details';
import { ExitDetailsService } from '../../services/exit-details.service';
import { ExitDetails } from '../../models/exit-details.model';

type Res = { success: boolean; message: string; statusCode: number; data: ExitDetails };
const ok = (data: ExitDetails) => of({ success: true, message: '', statusCode: 200, data });

const empty: ExitDetails = { employeeId: 7, version: 3 };
const left: ExitDetails = {
  employeeId: 7,
  lastWorkingDate: '2026-11-28',
  exitDate: '2026-11-30',
  exitReason: 'Moved abroad',
  clearanceStatus: 'PENDING',
  eligibleForRehire: true,
  version: 4,
};

function setup(
  data: ExitDetails,
  canEdit = true,
  overrides: Partial<Record<string, unknown>> = {},
) {
  const svc = { get: vi.fn(() => ok(data)), save: vi.fn(() => ok(left)), ...overrides };
  TestBed.configureTestingModule({
    imports: [EmployeeExitDetails],
    providers: [provideTranslateService(), { provide: ExitDetailsService, useValue: svc }],
  });
  const fixture = TestBed.createComponent(EmployeeExitDetails);
  fixture.componentRef.setInput('employeeId', 7);
  fixture.componentRef.setInput('canEdit', canEdit);
  fixture.detectChanges();
  return {
    fixture,
    comp: fixture.componentInstance,
    svc,
    el: fixture.nativeElement as HTMLElement,
  };
}

describe('EmployeeExitDetails', () => {
  it('shows the recorded exit details', () => {
    const { el } = setup(left);
    const text = el.textContent ?? '';
    expect(text).toContain('Moved abroad');
    expect(el.querySelector('.empty-state')).toBeNull();
  });

  it('shows an empty state when nothing is recorded, and an error with a retry', () => {
    const { el } = setup(empty);
    expect(el.querySelector('.empty-state')).not.toBeNull();
    TestBed.resetTestingModule();

    const get = vi.fn(() => throwError(() => new HttpErrorResponse({ status: 500 })));
    const failed = setup(left, true, { get });
    failed.el.querySelector<HTMLButtonElement>('.btn-retry')?.click();
    expect(get).toHaveBeenCalledTimes(2);
  });

  it('gives HR_MANAGER no edit button', () => {
    const { el } = setup(left, false);
    expect(el.querySelector('.btn-edit-exit')).toBeNull();
  });

  it('opens the form with the stored values, and refuses a last day after the exit date', () => {
    const { comp } = setup(left);
    comp.openEdit();
    expect(comp.form.getRawValue()).toEqual({
      lastWorkingDate: '2026-11-28',
      exitDate: '2026-11-30',
      exitReason: 'Moved abroad',
      clearanceStatus: 'PENDING',
      eligibleForRehire: 'yes',
    });

    comp.form.patchValue({ lastWorkingDate: '2026-12-01' });
    expect(comp.form.hasError('exitDatesOrder')).toBe(true);
    comp.form.patchValue({ lastWorkingDate: '2026-11-30' });
    expect(comp.form.hasError('exitDatesOrder')).toBe(false);
  });

  it('sends nulls for empty values, the trimmed reason and the version, once, then closes', () => {
    const pending = new Subject<Res>();
    const save = vi.fn(() => pending);
    const { comp } = setup(empty, true, { save });
    comp.openEdit();
    comp.form.patchValue({
      exitDate: '2026-11-30',
      exitReason: '  Resigned ',
      eligibleForRehire: 'no',
    });

    comp.onSave();
    comp.onSave();

    expect(save).toHaveBeenCalledTimes(1);
    expect(save).toHaveBeenCalledWith(7, {
      lastWorkingDate: null,
      exitDate: '2026-11-30',
      exitReason: 'Resigned',
      clearanceStatus: null,
      eligibleForRehire: false,
      version: 3,
    });
    pending.next({ success: true, message: '', statusCode: 200, data: left });
    pending.complete();
    expect(comp.showModal()).toBe(false);
    expect(comp.data()).toEqual(left);
  });

  it("keeps the dialog open on a refusal, and says why in the user's language", () => {
    const save = vi.fn(() =>
      throwError(
        () =>
          new HttpErrorResponse({
            status: 422,
            error: { errors: { ruleCode: 'EXIT_BEFORE_HIRE' } },
          }),
      ),
    );
    const { comp } = setup(left, true, { save });
    const translate = TestBed.inject(TranslateService);
    translate.setTranslation('en', {
      employee: { exit: { errors: { rules: { EXIT_BEFORE_HIRE: 'Before the hire date' } } } },
    });
    translate.use('en');
    comp.openEdit();

    comp.onSave();

    expect(comp.showModal()).toBe(true);
    expect(comp.error()).toBe('Before the hire date');
  });
});

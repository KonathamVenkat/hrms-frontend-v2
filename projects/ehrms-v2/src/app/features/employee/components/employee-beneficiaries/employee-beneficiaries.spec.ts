import { TestBed } from '@angular/core/testing';
import { HttpErrorResponse } from '@angular/common/http';
import { TranslateService, provideTranslateService } from '@ngx-translate/core';
import { Subject, of, throwError } from 'rxjs';

import { EmployeeBeneficiaries } from './employee-beneficiaries';
import { BeneficiaryService } from '../../services/beneficiary.service';
import { EmployeeInfoService } from '../../services/employee-info.service';
import { Beneficiaries } from '../../models/beneficiary.model';
import { DependantRecord } from '../../models/employee-info.model';

const ok = <T>(data: T) => of({ success: true, message: '', statusCode: 200, data });

const twoHeirs: Beneficiaries = {
  beneficiaries: [
    {
      dependantId: 1,
      firstName: 'Rose',
      lastName: 'Lado',
      relationName: 'Wife',
      sharePercent: 60,
      eligible: true,
    },
    { dependantId: 2, firstName: 'Ajak', relationName: 'Son', sharePercent: 40, eligible: true },
  ],
  totalPercent: 100,
  complete: true,
};
const none: Beneficiaries = { beneficiaries: [], totalPercent: 0, complete: false };

const family: DependantRecord[] = [
  {
    id: 1,
    employeeId: 10,
    isActive: true,
    version: 0,
    relationId: 1,
    relationName: 'Wife',
    firstName: 'Rose',
    isAlive: true,
  },
  {
    id: 2,
    employeeId: 10,
    isActive: true,
    version: 0,
    relationId: 2,
    relationName: 'Son',
    firstName: 'Ajak',
    isAlive: true,
  },
  {
    id: 3,
    employeeId: 10,
    isActive: false,
    version: 0,
    relationId: 2,
    firstName: 'Gone',
    isAlive: true,
  },
  {
    id: 4,
    employeeId: 10,
    isActive: true,
    version: 0,
    relationId: 3,
    firstName: 'Late',
    isAlive: false,
  },
];

function setup(
  data: Beneficiaries,
  canEdit = true,
  svcOverrides: Partial<Record<string, unknown>> = {},
) {
  const svc = {
    get: vi.fn(() => ok(data)),
    save: vi.fn(() => ok(twoHeirs)),
    ...svcOverrides,
  };
  const info = { getAll: vi.fn(() => ok(family)) };
  TestBed.configureTestingModule({
    imports: [EmployeeBeneficiaries],
    providers: [
      provideTranslateService(),
      { provide: BeneficiaryService, useValue: svc },
      { provide: EmployeeInfoService, useValue: info },
    ],
  });
  const fixture = TestBed.createComponent(EmployeeBeneficiaries);
  fixture.componentRef.setInput('employeeId', 10);
  fixture.componentRef.setInput('canEdit', canEdit);
  fixture.detectChanges();
  return {
    fixture,
    comp: fixture.componentInstance,
    svc,
    info,
    el: fixture.nativeElement as HTMLElement,
  };
}

describe('EmployeeBeneficiaries', () => {
  it('shows a loading state, then each beneficiary with their share', () => {
    const pending = new Subject<{
      success: boolean;
      message: string;
      statusCode: number;
      data: Beneficiaries;
    }>();
    const { fixture, el } = setup(twoHeirs, true, { get: vi.fn(() => pending) });
    expect(el.querySelector('[role="status"]')).not.toBeNull();

    pending.next({ success: true, message: '', statusCode: 200, data: twoHeirs });
    pending.complete();
    fixture.detectChanges();

    const rows = el.querySelectorAll('.beneficiary-row');
    expect(rows.length).toBe(2);
    expect(rows[0].textContent).toContain('Rose Lado');
    expect(rows[0].textContent).toContain('60');
    expect(el.querySelector('.incomplete-warning')).toBeNull();
  });

  it('shows the empty state, and an error with a retry that loads again', () => {
    const { el } = setup(none);
    expect(el.querySelector('.empty-state')).not.toBeNull();
    TestBed.resetTestingModule();

    const get = vi.fn(() => throwError(() => new HttpErrorResponse({ status: 500 })));
    const failed = setup(twoHeirs, true, { get });
    const retry = failed.el.querySelector<HTMLButtonElement>('.btn-retry');
    expect(retry).not.toBeNull();
    retry?.click();
    expect(get).toHaveBeenCalledTimes(2);
  });

  it('warns, in text, when the saved set is no longer complete', () => {
    const { el } = setup({
      ...twoHeirs,
      complete: false,
      beneficiaries: [{ ...twoHeirs.beneficiaries[0], eligible: false }, twoHeirs.beneficiaries[1]],
    });
    expect(el.querySelector('.incomplete-warning')?.getAttribute('role')).toBe('alert');
    expect(el.querySelector('.not-eligible')).not.toBeNull();
  });

  it('gives a reader without HR_ADMIN rights no edit button', () => {
    const { el } = setup(twoHeirs, false);
    expect(el.querySelector('.btn-edit-shares')).toBeNull();
  });

  it('edits only active, living family members, prefilled with their shares', () => {
    const { comp, info } = setup(twoHeirs);

    comp.openEdit();

    expect(info.getAll).toHaveBeenCalledWith(10, 'dependants');
    expect(comp.candidates().map((c) => c.id)).toEqual([1, 2]);
    expect(comp.form.getRawValue()).toEqual({ '1': 60, '2': 40 });
    expect(comp.totalOk()).toBe(true);
  });

  it('allows saving only at exactly 100%, adding up in hundredths (no rounding drift)', () => {
    const { comp } = setup(none);
    comp.openEdit();

    comp.form.setValue({ '1': 33.33, '2': 66.66 });
    expect(comp.total()).toBe(99.99);
    expect(comp.totalOk()).toBe(false);

    comp.form.setValue({ '1': 33.34, '2': 66.66 });
    expect(comp.total()).toBe(100);
    expect(comp.totalOk()).toBe(true);

    comp.form.setValue({ '1': null, '2': null });
    expect(comp.totalOk()).toBe(true); // clears the list
  });

  it('sends only the filled shares, once, then closes and shows the new set', () => {
    const pending = new Subject<{
      success: boolean;
      message: string;
      statusCode: number;
      data: Beneficiaries;
    }>();
    const save = vi.fn(() => pending);
    const { comp } = setup(none, true, { save });
    comp.openEdit();
    comp.form.setValue({ '1': 100, '2': null });

    comp.onSave();
    comp.onSave(); // double click while the first is in flight

    expect(save).toHaveBeenCalledTimes(1);
    expect(save).toHaveBeenCalledWith(10, { shares: [{ dependantId: 1, sharePercent: 100 }] });
    pending.next({ success: true, message: '', statusCode: 200, data: twoHeirs });
    expect(comp.showModal()).toBe(false);
    expect(comp.data()).toEqual(twoHeirs);
  });

  it("keeps the dialog open when the server refuses, and says why in the user's language", () => {
    const save = vi.fn(() =>
      throwError(
        () =>
          new HttpErrorResponse({
            status: 422,
            error: { errors: { ruleCode: 'BENEFICIARY_SHARES_TOTAL' } },
          }),
      ),
    );
    const { comp } = setup(none, true, { save });
    const translate = TestBed.inject(TranslateService);
    translate.setTranslation('en', {
      employee: {
        beneficiaries: { errors: { rules: { BENEFICIARY_SHARES_TOTAL: 'Must be 100%' } } },
      },
    });
    translate.use('en');
    comp.openEdit();
    comp.form.setValue({ '1': 100, '2': null });

    comp.onSave();

    expect(comp.showModal()).toBe(true);
    expect(comp.error()).toBe('Must be 100%');
  });
});

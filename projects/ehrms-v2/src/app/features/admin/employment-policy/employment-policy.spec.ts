import { TestBed } from '@angular/core/testing';
import { HttpErrorResponse } from '@angular/common/http';
import { provideTranslateService } from '@ngx-translate/core';
import { Subject, of, throwError } from 'rxjs';

import { EmploymentPolicyPage } from './employment-policy';
import { EmploymentPolicy, EmploymentPolicyService } from './employment-policy.service';

type Res = { success: boolean; message: string; statusCode: number; data: EmploymentPolicy };
const ok = (data: EmploymentPolicy) => of({ success: true, message: '', statusCode: 200, data });

function setup(overrides: Partial<Record<string, unknown>> = {}) {
  const svc = {
    get: vi.fn(() => ok({ retirementAge: 60, version: 2 })),
    update: vi.fn(() => ok({ retirementAge: 65, version: 3 })),
    ...overrides,
  };
  TestBed.configureTestingModule({
    imports: [EmploymentPolicyPage],
    providers: [provideTranslateService(), { provide: EmploymentPolicyService, useValue: svc }],
  });
  const fixture = TestBed.createComponent(EmploymentPolicyPage);
  fixture.detectChanges();
  return {
    fixture,
    comp: fixture.componentInstance,
    svc,
    el: fixture.nativeElement as HTMLElement,
  };
}

describe('EmploymentPolicyPage', () => {
  it('loads the current retirement age into the form', () => {
    const { comp } = setup();
    expect(comp.form.controls.retirementAge.value).toBe(60);
  });

  it('refuses an age outside 50 to 75 without calling the server', () => {
    const { comp, svc } = setup();
    comp.form.controls.retirementAge.setValue(49);
    comp.onSave();
    comp.form.controls.retirementAge.setValue(76);
    comp.onSave();
    expect(svc.update).not.toHaveBeenCalled();
  });

  it('saves once with the version, even on a double click, and keeps the new version', () => {
    const pending = new Subject<Res>();
    const update = vi.fn(() => pending);
    const { comp } = setup({ update });
    comp.form.controls.retirementAge.setValue(65);

    comp.onSave();
    comp.onSave();

    expect(update).toHaveBeenCalledTimes(1);
    expect(update).toHaveBeenCalledWith(65, 2);
    pending.next({
      success: true,
      message: '',
      statusCode: 200,
      data: { retirementAge: 65, version: 3 },
    });
    pending.complete();
    expect(comp.policy()?.version).toBe(3);
    expect(comp.form.pristine).toBe(true);
  });

  it('reports unsaved changes after an edit, and none once saved', () => {
    const { comp } = setup();
    expect(comp.hasUnsavedChanges()).toBe(false);

    comp.form.controls.retirementAge.setValue(65);
    comp.form.markAsDirty();
    expect(comp.hasUnsavedChanges()).toBe(true);
    const unload = new Event('beforeunload', { cancelable: true });
    comp.onBeforeUnload(unload);
    expect(unload.defaultPrevented).toBe(true);

    comp.onSave();
    expect(comp.hasUnsavedChanges()).toBe(false);
  });

  it('shows an error with a retry when loading fails', () => {
    const get = vi.fn(() => throwError(() => new HttpErrorResponse({ status: 500 })));
    const { el } = setup({ get });
    el.querySelector<HTMLButtonElement>('.btn-retry')?.click();
    expect(get).toHaveBeenCalledTimes(2);
  });
});

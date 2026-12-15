import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { TranslateService, provideTranslateService } from '@ngx-translate/core';
import { of } from 'rxjs';

import { EmployeeForm } from './employee-form';
import { EmployeeService } from '../../services/employee';
import { Auth } from '../../../../core/auth/auth';
import { LanguageService } from '../../../../core/services/language.service';

function setup() {
  const lookups = () => of({ success: true, message: '', statusCode: 200, data: [] });
  TestBed.configureTestingModule({
    imports: [EmployeeForm],
    providers: [
      provideTranslateService(),
      provideRouter([]),
      { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap({}) } } },
      {
        provide: EmployeeService,
        useValue: {
          getNationalities: lookups,
          getReligions: lookups,
          getDepartments: lookups,
          getDesignations: lookups,
        },
      },
      { provide: Auth, useValue: { getRole: () => 'HR_ADMIN', hasAnyRole: () => true } },
      {
        provide: LanguageService,
        useValue: { direction: signal('ltr'), currentLang: signal('en') },
      },
    ],
  });
  const fixture = TestBed.createComponent(EmployeeForm);
  fixture.detectChanges();
  return fixture.componentInstance;
}

describe('EmployeeForm unsaved changes', () => {
  it('has none until something is typed, and then asks before leaving', () => {
    const component = setup();
    expect(component.hasUnsavedChanges()).toBe(false);

    component.form.controls.firstName.setValue('Sara');
    component.form.controls.firstName.markAsDirty();

    expect(component.hasUnsavedChanges()).toBe(true);
  });

  it('does not ask once the employee was saved', () => {
    const component = setup();
    component.form.controls.firstName.markAsDirty();

    component.success.set(true);

    expect(component.hasUnsavedChanges()).toBe(false);
  });

  it('asks the browser to warn before the tab closes, only while there are unsaved edits', () => {
    const component = setup();
    const clean = new Event('beforeunload', { cancelable: true }) as BeforeUnloadEvent;
    component.onBeforeUnload(clean);
    expect(clean.defaultPrevented).toBe(false);

    component.form.controls.firstName.markAsDirty();
    const dirty = new Event('beforeunload', { cancelable: true }) as BeforeUnloadEvent;
    component.onBeforeUnload(dirty);
    expect(dirty.defaultPrevented).toBe(true);
  });
});

describe('EmployeeForm field rules', () => {
  it('leaves the personal e-mail optional, but checks one that is typed', () => {
    const email = setup().form.controls.personalEmail;

    email.setValue('');
    expect(email.errors).toBeNull();
    email.setValue('not-an-email');
    expect(email.errors?.['email']).toBeTruthy();
  });

  it('accepts usual phone numbers and an empty phone, and refuses text or too few digits', () => {
    const phone = setup().form.controls.personalPhone;

    for (const ok of ['', '+211 912 345 678', '0912345678', '(0)912-345-678']) {
      phone.setValue(ok);
      expect(phone.errors, ok).toBeNull();
    }
    for (const bad of ['call me', '12345', '1234567890123456', '++211912345678']) {
      phone.setValue(bad);
      expect(phone.errors?.['phoneFormat'], bad).toBe(true);
    }
  });

  it('refuses a name with an invisible or control character, in English and in Arabic', () => {
    const form = setup().form;

    form.controls.firstName.setValue('Gra\u200Bce');
    form.controls.middleNameAr.setValue('عبد\u0007الله');
    expect(form.controls.firstName.errors?.['invisibleChars']).toBe(true);
    expect(form.controls.middleNameAr.errors?.['invisibleChars']).toBe(true);

    form.controls.firstName.setValue('Mary-Anne');
    form.controls.middleNameAr.setValue('عبد الله');
    expect(form.controls.firstName.errors).toBeNull();
    expect(form.controls.middleNameAr.errors).toBeNull();
  });

  it('requires the employee to be 18 to 70 years old on the hire date', () => {
    const form = setup().form;
    const age = (born: string) => {
      form.controls.dateOfBirth.setValue(born);
      form.controls.hireDate.setValue('2026-09-01');
      return form.controls.hireDate.errors?.['ageAtHire'] ?? null;
    };

    expect(age('2008-09-01')).toBeNull(); // 18 that day
    expect(age('2008-09-02')).toBe(true); // a day short of 18
    expect(age('1955-09-02')).toBeNull(); // 70
    expect(age('1955-09-01')).toBe(true); // 71
  });
});

describe('EmployeeForm roles', () => {
  it('offers General Manager and CEO besides the HR and employee roles', () => {
    expect(setup().roles).toEqual(['HR_ADMIN', 'HR_MANAGER', 'EMPLOYEE', 'GENERAL_MANAGER', 'CEO']);
  });

  it('shows its own text when the General Manager or CEO role is already held', () => {
    const component = setup();
    TestBed.inject(TranslateService).setTranslation('en', {
      employee: {
        form: { errors: { rules: { ROLE_ALREADY_HELD: 'Someone else already has this role.' } } },
      },
    });
    TestBed.inject(TranslateService).use('en');

    component['handleError'](
      new HttpErrorResponse({
        status: 409,
        error: { message: 'raw server text', errors: { ruleCode: 'ROLE_ALREADY_HELD' } },
      }),
    );

    expect(component.error()).toBe('Someone else already has this role.');
  });
});

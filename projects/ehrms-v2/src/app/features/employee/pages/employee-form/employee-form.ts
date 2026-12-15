// src/app/features/employee/pages/employee-form/employee-form.ts
import { HasUnsavedChanges } from '../../../../core/guards/unsaved-changes.guard';
import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  computed,
  signal,
  inject,
  DestroyRef,
} from '@angular/core';
import {
  FormBuilder,
  Validators,
  ReactiveFormsModule,
  AbstractControl,
  ValidationErrors,
  ValidatorFn,
} from '@angular/forms';
import { Router, ActivatedRoute } from '@angular/router';
import { finalize, timer } from 'rxjs';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';

import { EmployeeService } from '../../services/employee';
import { CreateEmployeePayload, UpdateEmployeePayload } from '../../models/employee';
import { InfoLookup } from '../../models/employee-info.model';
import { LookupOption } from '../../utils/lookup-options';
import { Auth } from '../../../../core/auth/auth';
import { LanguageService } from '../../../../core/services/language.service';
import { getHttpErrorMessage, ruleMessage } from '../../../../core/utils/http-error-message';
import {
  NEW_PASSWORD_VALIDATORS,
  PASSWORD_MIN_LENGTH,
} from '../../../../core/validators/password.validators';
import { FieldA11yDirective } from '../../../../core/directives/field-a11y.directive';
import { DateInput } from '../../../../shared/date-input/date-input';
import { fieldErrorMessage, isFieldInvalid } from '../../../../core/forms/field-errors';

/** Names may not hold control or invisible characters (the backend refuses them too). */
const noInvisibleChars: ValidatorFn = (control) =>
  typeof control.value === 'string' && /[\p{Cc}\p{Cf}]/u.test(control.value)
    ? { invisibleChars: true }
    : null;

/** 7 to 15 digits, with an optional leading + and spaces, hyphens or brackets; empty means no phone (as the backend). */
const PHONE = /^(?=(?:\D*\d){7,15}\D*$)\+?[0-9 ()-]+$/;
const phoneFormat: ValidatorFn = (control) =>
  !control.value || PHONE.test(control.value) ? null : { phoneFormat: true };

/** Youngest and oldest an employee may be on the hire date (same rule as the backend). */
const MIN_AGE_AT_HIRE = 18;
const MAX_AGE_AT_HIRE = 70;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Whole years from one YYYY-MM-DD date to another, read as calendar dates (no time zone involved). */
function yearsBetween(from: string, to: string): number {
  const [fy, fm, fd] = from.split('-').map(Number);
  const [ty, tm, td] = to.split('-').map(Number);
  return ty - fy - (tm < fm || (tm === fm && td < fd) ? 1 : 0);
}

const ageAtHire: ValidatorFn = (control) => {
  const born: unknown = control.parent?.get('dateOfBirth')?.value;
  const hired: unknown = control.value;
  if (typeof born !== 'string' || typeof hired !== 'string') return null;
  if (!ISO_DATE.test(born) || !ISO_DATE.test(hired)) return null;
  const age = yearsBetween(born, hired);
  return age < MIN_AGE_AT_HIRE || age > MAX_AGE_AT_HIRE ? { ageAtHire: true } : null;
};

/** A nationality or religion the employee already has, as the detail answer gives it. */
interface SavedMaster {
  id: number;
  name?: string;
  nameAr?: string;
}

/** Personal/employment values shared by the create and update forms. */
type CommonFormValue = {
  firstName: string;
  firstNameAr: string;
  middleName: string;
  middleNameAr: string;
  fourthName: string;
  fourthNameAr: string;
  lastName: string;
  lastNameAr: string;
  dateOfBirth: string;
  placeOfBirth: string;
  notes: string;
  gender: string;
  bloodGroup: string;
  maritalStatus: string;
  nationalityId: string;
  religionId: string;
  personalEmail: string;
  personalPhone: string;
  workPhone: string;
  hireDate: string;
  probationEndDate: string;
  confirmationDate: string;
  employmentType: string;
};

@Component({
  selector: 'app-employee-form',
  imports: [ReactiveFormsModule, FieldA11yDirective, TranslatePipe, DateInput],
  templateUrl: './employee-form.html',
  styleUrl: './employee-form.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(window:beforeunload)': 'onBeforeUnload($event)' },
})
export class EmployeeForm implements OnInit, HasUnsavedChanges {
  private fb = inject(FormBuilder);
  private router = inject(Router);
  private route = inject(ActivatedRoute);
  private empService = inject(EmployeeService);
  private destroyRef = inject(DestroyRef);
  private auth = inject(Auth);
  private translate = inject(TranslateService);
  private language = inject(LanguageService);

  // ── Nationality / religion dropdowns: the value is the master id ──
  private nationalities = signal<InfoLookup[]>([]);
  private religions = signal<InfoLookup[]>([]);
  /** Edit mode: the saved entries, kept selectable even when since deactivated (the lists hold active ones only). */
  private loadedNationality = signal<SavedMaster | null>(null);
  private loadedReligion = signal<SavedMaster | null>(null);
  readonly nationalityOptions = computed(() =>
    this.masterOptions(this.nationalities(), this.loadedNationality()),
  );
  readonly religionOptions = computed(() =>
    this.masterOptions(this.religions(), this.loadedReligion()),
  );

  private masterOptions(list: InfoLookup[], saved: SavedMaster | null): LookupOption[] {
    const arabic = this.language.currentLang() === 'ar';
    const options = list.map((m) => ({
      value: String(m.id),
      label: arabic && m.nameAr ? m.nameAr : m.name,
    }));
    if (saved && !options.some((o) => o.value === String(saved.id))) {
      const label = (arabic && saved.nameAr) || saved.name || String(saved.id);
      options.unshift({ value: String(saved.id), label });
    }
    return options;
  }

  // ── State ─────────────────────────────────────────────────
  loading = signal(false);
  loadingEmployee = signal(false);
  error = signal<string | null>(null);
  success = signal(false);
  isEdit = signal(false);
  empId = signal<number | null>(null);
  hidePassword = signal(true);

  // ── Read-only fields for edit mode display ─────────────────
  employeeCode = signal<string>('');
  workEmailReadOnly = signal<string>('');

  // ── Role: only an HR_ADMIN may assign or change a role (the backend enforces it on
  // both create and update; the form just avoids offering what would be rejected) ────
  isHrAdmin = signal(false);
  /** Edit mode: false when the employee has no linked login, so there is no role to send. */
  hasLogin = signal(true);
  /** Edit mode: the status the employee currently has, kept selectable even if it is an exit status. */
  private loadedVersion = signal<number | undefined>(undefined);
  private loadedStatus = signal<string | null>(null);

  readonly passwordMinLength = PASSWORD_MIN_LENGTH;

  // ── Enum options ──────────────────────────────────────────
  readonly genders = ['MALE', 'FEMALE', 'OTHER', 'PREFER_NOT_TO_SAY'];
  readonly bloodGroups = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];
  readonly maritalStatuses = ['SINGLE', 'MARRIED', 'DIVORCED', 'WIDOWED', 'SEPARATED'];
  readonly empTypes = ['FULL_TIME', 'PART_TIME', 'CONTRACT', 'INTERN', 'CONSULTANT'];
  // Statuses an employee can be moved between while still employed. Leaving employment
  // (TERMINATED / RESIGNED / RETIRED) is recorded with Deactivate on the detail page, which
  // also revokes the login — the backend rejects it through a plain edit.
  readonly employedStatuses = ['ACTIVE', 'PROBATION', 'NOTICE_PERIOD', 'ON_HOLD'];
  // A brand-new employee can only start as PROBATION or ACTIVE.
  readonly creatableStatuses = ['PROBATION', 'ACTIVE'];
  // GENERAL_MANAGER and CEO: one active holder each (the server refuses a second one).
  readonly roles = ['HR_ADMIN', 'HR_MANAGER', 'EMPLOYEE', 'GENERAL_MANAGER', 'CEO'];

  get statusOptions(): string[] {
    if (!this.isEdit()) return this.creatableStatuses;
    const current = this.loadedStatus();
    return current && !this.employedStatuses.includes(current)
      ? [current, ...this.employedStatuses]
      : this.employedStatuses;
  }

  // ── Cross-field date validators (declared before the form that uses them) ───
  private hireDateValidator = (control: AbstractControl): ValidationErrors | null => {
    const dob = control.parent?.get('dateOfBirth')?.value;
    if (!control.value || !dob) return null;
    return new Date(control.value) < new Date(dob) ? { hireBeforeBirth: true } : null;
  };

  private probationEndValidator = (control: AbstractControl): ValidationErrors | null => {
    const hireDate = control.parent?.get('hireDate')?.value;
    if (!control.value || !hireDate) return null;
    return new Date(control.value) < new Date(hireDate) ? { probationBeforeHire: true } : null;
  };

  private confirmationDateValidator = (control: AbstractControl): ValidationErrors | null => {
    const probationEnd = control.parent?.get('probationEndDate')?.value;
    if (!control.value || !probationEnd) return null;
    return new Date(control.value) < new Date(probationEnd)
      ? { confirmationBeforeProbation: true }
      : null;
  };

  // ── Typed reactive form ────────────────────────────────────
  readonly form = this.fb.nonNullable.group({
    // Personal
    firstName: [
      '',
      [Validators.required, Validators.minLength(2), Validators.maxLength(100), noInvisibleChars],
    ],
    firstNameAr: ['', [Validators.required, Validators.maxLength(200), noInvisibleChars]],
    middleName: ['', [Validators.maxLength(100), noInvisibleChars]],
    middleNameAr: ['', [Validators.maxLength(200), noInvisibleChars]],
    fourthName: ['', [Validators.maxLength(100), noInvisibleChars]],
    fourthNameAr: ['', [Validators.maxLength(200), noInvisibleChars]],
    lastName: [
      '',
      [Validators.required, Validators.minLength(2), Validators.maxLength(100), noInvisibleChars],
    ],
    lastNameAr: ['', [Validators.required, Validators.maxLength(200), noInvisibleChars]],
    dateOfBirth: ['', Validators.required],
    placeOfBirth: ['', Validators.maxLength(200)],
    notes: ['', Validators.maxLength(1000)],
    gender: ['', Validators.required],
    bloodGroup: [''],
    maritalStatus: [''],
    nationalityId: [''],
    religionId: [''],

    // Contact
    // Optional: not every employee has a personal e-mail (the login uses the work e-mail).
    personalEmail: ['', [Validators.email, Validators.maxLength(200)]],
    personalPhone: ['', [Validators.maxLength(30), phoneFormat]],
    workPhone: ['', [Validators.maxLength(30), phoneFormat]],

    // Employment
    hireDate: ['', [Validators.required, this.hireDateValidator, ageAtHire]],
    probationEndDate: ['', this.probationEndValidator],
    confirmationDate: ['', this.confirmationDateValidator],
    employmentType: ['FULL_TIME', Validators.required],
    employmentStatus: ['PROBATION', Validators.required],

    // Auth (username/password: create only)
    username: [''],
    password: [''],
    role: ['EMPLOYEE', Validators.required],
  });

  // ── Lifecycle ─────────────────────────────────────────────
  ngOnInit(): void {
    const idParam = this.route.snapshot.paramMap.get('id');
    if (idParam) {
      const id = Number(idParam);
      if (!Number.isInteger(id) || id <= 0) {
        this.router.navigateByUrl('/app/employee/list');
        return;
      }
      this.isEdit.set(true);
      this.empId.set(id);
    }

    this.isHrAdmin.set(this.auth.getRole() === 'HR_ADMIN');
    this.configureForMode();
    this.loadLookups();

    if (this.isEdit()) {
      this.loadEmployeeForEdit(this.empId()!);
    }
  }

  private loadLookups(): void {
    const failed = () => this.error.set(this.translate.instant('employee.form.errors.lookups'));
    this.empService
      .getNationalities()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({ next: (res) => this.nationalities.set(res.data ?? []), error: failed });
    this.empService
      .getReligions()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({ next: (res) => this.religions.set(res.data ?? []), error: failed });
  }

  /** Mode-specific validators/enablement, plus re-validation of the date chain. */
  private configureForMode(): void {
    if (!this.isEdit()) {
      this.ctrl('username').setValidators([
        Validators.required,
        Validators.minLength(3),
        Validators.maxLength(50),
        Validators.pattern('^[a-zA-Z0-9._-]+$'),
      ]);
      // Same rules as change-password / HR reset (the backend's PasswordPolicy is authoritative).
      this.ctrl('password').setValidators(NEW_PASSWORD_VALIDATORS);
      this.ctrl('username').updateValueAndValidity();
      this.ctrl('password').updateValueAndValidity();
    }

    // Only HR_ADMIN may assign or change a role. Disabled controls are left out of
    // form.value but still readable through getRawValue(), so a non-admin creating an
    // employee still submits the fixed EMPLOYEE role.
    if (!this.isHrAdmin()) {
      this.ctrl('role').disable();
    }

    // Cross-field date validators only look at sibling values when they
    // themselves run — re-run the dependent control whenever the one it
    // depends on changes.
    this.ctrl('dateOfBirth')
      .valueChanges.pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.ctrl('hireDate').updateValueAndValidity());
    this.ctrl('hireDate')
      .valueChanges.pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.ctrl('probationEndDate').updateValueAndValidity());
    this.ctrl('probationEndDate')
      .valueChanges.pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.ctrl('confirmationDate').updateValueAndValidity());
  }

  // ── Load employee data for edit mode ──────────────────────
  private loadEmployeeForEdit(id: number): void {
    this.loadingEmployee.set(true);

    this.empService
      .getEmployee(id)
      .pipe(
        finalize(() => this.loadingEmployee.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (res) => {
          if (res.success && res.data) {
            const e = res.data;
            this.loadedNationality.set(
              e.nationalityId
                ? { id: e.nationalityId, name: e.nationality, nameAr: e.nationalityNameAr }
                : null,
            );
            this.loadedReligion.set(
              e.religionId
                ? { id: e.religionId, name: e.religion, nameAr: e.religionNameAr }
                : null,
            );

            if (!e.isActive) {
              // The backend refuses edits to a deactivated employee; say why up front.
              this.error.set(this.translate.instant('employee.form.errors.inactive'));
            }

            // Store read-only display values
            this.employeeCode.set(e.employeeCode ?? '');
            this.workEmailReadOnly.set(e.workEmail ?? '');
            this.loadedStatus.set(e.employmentStatus ?? null);
            this.loadedVersion.set(e.version);

            // Patch all editable fields into form
            this.form.patchValue({
              firstName: e.firstName ?? '',
              firstNameAr: e.firstNameAr ?? '',
              middleName: e.middleName ?? '',
              middleNameAr: e.middleNameAr ?? '',
              fourthName: e.fourthName ?? '',
              fourthNameAr: e.fourthNameAr ?? '',
              lastName: e.lastName ?? '',
              lastNameAr: e.lastNameAr ?? '',
              dateOfBirth: e.dateOfBirth ?? '',
              placeOfBirth: e.placeOfBirth ?? '',
              notes: e.notes ?? '',
              gender: e.gender ?? '',
              bloodGroup: e.bloodGroup ?? '',
              maritalStatus: e.maritalStatus ?? '',
              nationalityId: e.nationalityId ? String(e.nationalityId) : '',
              religionId: e.religionId ? String(e.religionId) : '',
              personalEmail: e.personalEmail ?? '',
              personalPhone: e.personalPhone ?? '',
              workPhone: e.workPhone ?? '',
              hireDate: e.hireDate ?? '',
              probationEndDate: e.probationEndDate ?? '',
              confirmationDate: e.confirmationDate ?? '',
              employmentType: e.employmentType ?? 'FULL_TIME',
              employmentStatus: e.employmentStatus ?? 'PROBATION',
            });

            // Show the employee's REAL role. Defaulting it (as this form used to) made every
            // HR_ADMIN edit silently demote the employee to EMPLOYEE on save.
            if (e.role) {
              this.ctrl('role').setValue(e.role);
            } else {
              // No linked login → no role to display or send.
              this.hasLogin.set(false);
              this.ctrl('role').disable();
            }
          } else {
            this.error.set(
              res.message || this.translate.instant('employee.form.errors.loadFailed'),
            );
          }
        },
        error: (err: unknown) =>
          this.error.set(
            getHttpErrorMessage(this.translate, err, {
              404: this.translate.instant('employee.form.errors.notFound'),
            }),
          ),
      });
  }

  // ── Helpers ───────────────────────────────────────────────
  ctrl(name: string): AbstractControl {
    return this.form.get(name)!;
  }

  isInvalid(name: string): boolean {
    return isFieldInvalid(this.form.get(name));
  }

  /** Error codes beyond the standard validators, mapped to their translation keys. */
  private readonly customErrors = {
    policy: 'auth.changePassword.errors.policy',
    hireBeforeBirth: 'employee.form.errors.hireBeforeBirth',
    probationBeforeHire: 'employee.form.errors.probationBeforeHire',
    confirmationBeforeProbation: 'employee.form.errors.confirmationBeforeProbation',
    invisibleChars: 'employee.form.errors.invisibleChars',
    phoneFormat: 'employee.form.errors.phoneFormat',
    ageAtHire: 'employee.form.errors.ageAtHire',
  } as const;

  getError(name: string): string {
    return fieldErrorMessage(this.form.get(name), this.translate, this.customErrors);
  }

  togglePassword(): void {
    this.hidePassword.update((v) => !v);
  }

  // ── Submit ────────────────────────────────────────────────
  onSubmit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.error.set(this.translate.instant('employee.form.errors.fixValidation'));
      return;
    }

    this.loading.set(true);
    this.error.set(null);

    if (this.isEdit()) {
      this.submitUpdate();
    } else {
      this.submitCreate();
    }
  }

  /** Fields shared by both create and update payloads. */
  private buildCommonPayload(
    v: CommonFormValue,
  ): Omit<CreateEmployeePayload, 'username' | 'password' | 'role'> {
    return {
      firstName: v.firstName,
      firstNameAr: v.firstNameAr,
      middleName: v.middleName || undefined,
      middleNameAr: v.middleNameAr || undefined,
      fourthName: v.fourthName || undefined,
      fourthNameAr: v.fourthNameAr || undefined,
      lastName: v.lastName,
      lastNameAr: v.lastNameAr,
      dateOfBirth: v.dateOfBirth,
      placeOfBirth: v.placeOfBirth || undefined,
      notes: v.notes || undefined,
      gender: v.gender,
      bloodGroup: v.bloodGroup || undefined,
      maritalStatus: v.maritalStatus || undefined,
      nationalityId: v.nationalityId ? Number(v.nationalityId) : null,
      religionId: v.religionId ? Number(v.religionId) : null,
      personalEmail: v.personalEmail.trim() || null,
      personalPhone: v.personalPhone || undefined,
      workPhone: v.workPhone || undefined,
      hireDate: v.hireDate,
      probationEndDate: v.probationEndDate || undefined,
      confirmationDate: v.confirmationDate || undefined,
      employmentType: v.employmentType,
    };
  }

  private submitCreate(): void {
    // getRawValue so the role of a non-admin (disabled control) is still included.
    const v = this.form.getRawValue();
    const payload: CreateEmployeePayload = {
      ...this.buildCommonPayload(v),
      employmentStatus: v.employmentStatus || 'PROBATION',
      username: v.username,
      password: v.password,
      role: this.isHrAdmin() ? v.role : 'EMPLOYEE',
    };

    this.empService
      .createEmployee(payload)
      .pipe(
        finalize(() => this.loading.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (res) => {
          if (res.success) {
            this.success.set(true);
            this.navigateAfterSave(() => this.router.navigateByUrl('/app/employee/list'));
          } else {
            this.error.set(
              res.message || this.translate.instant('employee.form.errors.createFailed'),
            );
          }
        },
        error: (err: unknown) => this.handleError(err),
      });
  }

  /** Leaves the form after the success banner has been visible for a moment. */
  private navigateAfterSave(navigate: () => unknown): void {
    timer(1500)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => navigate());
  }

  private submitUpdate(): void {
    const v = this.form.getRawValue();
    const payload: UpdateEmployeePayload = {
      ...this.buildCommonPayload(v),
      employmentStatus: v.employmentStatus,
      // Only an HR_ADMIN editing an employee who has a login sends a role at all.
      role: this.isHrAdmin() && this.hasLogin() ? v.role : undefined,
      version: this.loadedVersion(),
    };

    this.empService
      .updateEmployee(this.empId()!, payload)
      .pipe(
        finalize(() => this.loading.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (res) => {
          if (res.success) {
            this.success.set(true);
            this.navigateAfterSave(() =>
              this.router.navigate(['/app/employee/detail', this.empId()]),
            );
          } else {
            this.error.set(
              res.message || this.translate.instant('employee.form.errors.updateFailed'),
            );
          }
        },
        error: (err: unknown) => this.handleError(err),
      });
  }

  private handleError(err: unknown): void {
    const message = (err as { error?: { message?: string } } | null)?.error?.message;
    this.error.set(
      ruleMessage(this.translate, err, 'employee.form.errors.rules') ??
        getHttpErrorMessage(this.translate, err, {
          409: message || this.translate.instant('employee.form.errors.duplicateEmailOrUsername'),
          404: this.translate.instant('employee.form.errors.notFound'),
        }),
    );
  }

  /** Typed-in edits that were not saved yet (the route guard asks before leaving; a saved form is left alone). */
  hasUnsavedChanges(): boolean {
    return this.form.dirty && !this.success();
  }

  /** Closing the browser tab or reloading: the browser shows its own warning. */
  onBeforeUnload(event: BeforeUnloadEvent): void {
    if (this.hasUnsavedChanges()) event.preventDefault();
  }

  cancel(): void {
    if (this.isEdit() && this.empId()) {
      this.router.navigate(['/app/employee/detail', this.empId()]);
    } else {
      this.router.navigateByUrl('/app/employee/list');
    }
  }
}

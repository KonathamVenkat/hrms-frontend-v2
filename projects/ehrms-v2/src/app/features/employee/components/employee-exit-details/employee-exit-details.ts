import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  OnInit,
  computed,
  inject,
  input,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { HttpErrorResponse } from '@angular/common/http';
import {
  AbstractControl,
  FormControl,
  FormGroup,
  ReactiveFormsModule,
  ValidationErrors,
  Validators,
} from '@angular/forms';
import { CdkTrapFocus } from '@angular/cdk/a11y';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { finalize } from 'rxjs';

import { AccessibleDialogDirective } from '../../../../core/directives/accessible-dialog.directive';
import { DiscardPrompt } from '../../../../core/forms/discard-prompt';
import { formatDisplayDate } from '../../../../core/utils/display-date';
import { getHttpErrorMessage } from '../../../../core/utils/http-error-message';
import { LanguageService } from '../../../../core/services/language.service';
import { timedMessage } from '../../../../core/utils/timed-message';
import { DateInput } from '../../../../shared/date-input/date-input';
import { DiscardChanges } from '../../../../shared/discard-changes/discard-changes';
import { ClearanceStatus, ExitDetails } from '../../models/exit-details.model';
import { ExitDetailsService } from '../../services/exit-details.service';

type Rehire = '' | 'yes' | 'no';

/** The last working day cannot be after the exit date (the server checks it too, and the hire date). */
function exitDatesOrder(group: AbstractControl): ValidationErrors | null {
  const last = group.get('lastWorkingDate')?.value as string;
  const exit = group.get('exitDate')?.value as string;
  return last && exit && last > exit ? { exitDatesOrder: true } : null;
}

/**
 * Exit details (go-live list M5) on the Job tab, for HR staff only: last working day, exit date, reason, clearance,
 * eligible for rehire. HR_ADMIN (`canEdit`) records them; the server enforces the roles and the date rules.
 */
@Component({
  selector: 'app-employee-exit-details',
  imports: [
    AccessibleDialogDirective,
    CdkTrapFocus,
    DateInput,
    DiscardChanges,
    ReactiveFormsModule,
    TranslatePipe,
  ],
  templateUrl: './employee-exit-details.html',
  styleUrl: './employee-exit-details.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EmployeeExitDetails implements OnInit {
  readonly employeeId = input.required<number>();
  readonly canEdit = input(false);

  private readonly svc = inject(ExitDetailsService);
  private readonly translate = inject(TranslateService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly language = inject(LanguageService);

  readonly data = signal<ExitDetails | null>(null);
  readonly loading = signal(true);
  readonly loadFailed = signal(false);
  readonly showModal = signal(false);
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);
  readonly successMsg = signal<string | null>(null);
  private readonly showSuccess = timedMessage(this.successMsg, this.destroyRef);

  readonly form = new FormGroup(
    {
      lastWorkingDate: new FormControl('', { nonNullable: true }),
      exitDate: new FormControl('', { nonNullable: true }),
      exitReason: new FormControl('', {
        nonNullable: true,
        validators: [Validators.maxLength(500)],
      }),
      clearanceStatus: new FormControl<ClearanceStatus | ''>('', { nonNullable: true }),
      eligibleForRehire: new FormControl<Rehire>('', { nonNullable: true }),
    },
    { validators: exitDatesOrder },
  );

  readonly discard = new DiscardPrompt(() => this.showModal() && this.form.dirty);

  ngOnInit(): void {
    this.load();
  }

  /** What the card shows; null while nothing about the exit is recorded (the empty state). */
  readonly view = computed(() => {
    const d = this.data();
    if (
      !d ||
      (!d.lastWorkingDate &&
        !d.exitDate &&
        !d.exitReason &&
        !d.clearanceStatus &&
        d.eligibleForRehire == null)
    ) {
      return null;
    }
    const lang = this.language.currentLang();
    return {
      lastWorkingDate: formatDisplayDate(d.lastWorkingDate, lang),
      exitDate: formatDisplayDate(d.exitDate, lang),
      exitReason: d.exitReason ?? '—',
      clearanceKey: d.clearanceStatus ? `employee.exit.clearance.${d.clearanceStatus}` : null,
      rehireKey:
        d.eligibleForRehire == null
          ? null
          : d.eligibleForRehire
            ? 'employee.exit.rehireYes'
            : 'employee.exit.rehireNo',
    };
  });

  load(): void {
    this.loading.set(true);
    this.loadFailed.set(false);
    this.svc
      .get(this.employeeId())
      .pipe(
        finalize(() => this.loading.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (res) => this.data.set(res.data),
        error: () => this.loadFailed.set(true),
      });
  }

  openEdit(): void {
    const d = this.data();
    this.form.reset({
      lastWorkingDate: d?.lastWorkingDate ?? '',
      exitDate: d?.exitDate ?? '',
      exitReason: d?.exitReason ?? '',
      clearanceStatus: d?.clearanceStatus ?? '',
      eligibleForRehire: d?.eligibleForRehire == null ? '' : d.eligibleForRehire ? 'yes' : 'no',
    });
    this.error.set(null);
    this.showModal.set(true);
  }

  onSave(): void {
    const d = this.data();
    if (this.saving() || !d) return;
    this.form.markAllAsTouched();
    if (this.form.invalid) return;
    const v = this.form.getRawValue();
    this.saving.set(true);
    this.error.set(null);
    this.svc
      .save(this.employeeId(), {
        lastWorkingDate: v.lastWorkingDate || null,
        exitDate: v.exitDate || null,
        exitReason: v.exitReason.trim() || null,
        clearanceStatus: v.clearanceStatus || null,
        eligibleForRehire: v.eligibleForRehire === '' ? null : v.eligibleForRehire === 'yes',
        version: d.version,
      })
      .pipe(
        finalize(() => this.saving.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (res) => {
          this.data.set(res.data);
          this.closeModal();
          this.showSuccess(this.translate.instant('employee.exit.saved'));
        },
        error: (err: HttpErrorResponse) => this.error.set(this.messageOf(err)),
      });
  }

  requestClose(): void {
    this.discard.request(() => this.closeModal());
  }

  closeModal(): void {
    this.showModal.set(false);
    this.discard.keep();
    this.form.markAsPristine();
    this.error.set(null);
  }

  private messageOf(err: HttpErrorResponse): string {
    const rule: unknown = err.error?.errors?.ruleCode;
    if (typeof rule === 'string') {
      const key = `employee.exit.errors.rules.${rule}`;
      const text = this.translate.instant(key);
      if (text !== key) return text;
    }
    return getHttpErrorMessage(this.translate, err, {
      409: this.translate.instant('employee.info.errors.stale'),
    });
  }
}

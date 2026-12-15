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
import { FormControl, FormRecord, ReactiveFormsModule, Validators } from '@angular/forms';
import { CdkTrapFocus } from '@angular/cdk/a11y';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { finalize } from 'rxjs';

import { AccessibleDialogDirective } from '../../../../core/directives/accessible-dialog.directive';
import { DiscardPrompt } from '../../../../core/forms/discard-prompt';
import { getHttpErrorMessage } from '../../../../core/utils/http-error-message';
import { timedMessage } from '../../../../core/utils/timed-message';
import { DiscardChanges } from '../../../../shared/discard-changes/discard-changes';
import { Beneficiaries, BeneficiaryShare } from '../../models/beneficiary.model';
import { DependantRecord } from '../../models/employee-info.model';
import { BeneficiaryService } from '../../services/beneficiary.service';
import { EmployeeInfoService } from '../../services/employee-info.service';

/** Hundredths of a percent, so 33.34 + 66.66 is exactly 100 (no floating-point drift). */
const hundredths = (v: number | null): number => (v === null ? 0 : Math.round(v * 100));

const fullName = (p: {
  firstName: string;
  middleName?: string;
  lastName?: string;
  fourthName?: string;
}) => [p.firstName, p.middleName, p.lastName, p.fourthName].filter((x) => !!x).join(' ');

/**
 * Beneficiaries of end-of-service and death benefits (go-live list M4), on the Family tab. Everyone who may see the
 * family sees the shares; only HR_ADMIN (`canEdit`) changes them, and the server enforces that and the 100% rule.
 */
@Component({
  selector: 'app-employee-beneficiaries',
  imports: [
    AccessibleDialogDirective,
    CdkTrapFocus,
    DiscardChanges,
    ReactiveFormsModule,
    TranslatePipe,
  ],
  templateUrl: './employee-beneficiaries.html',
  styleUrl: './employee-beneficiaries.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EmployeeBeneficiaries implements OnInit {
  readonly employeeId = input.required<number>();
  readonly canEdit = input(false);

  private readonly svc = inject(BeneficiaryService);
  private readonly info = inject(EmployeeInfoService);
  private readonly translate = inject(TranslateService);
  private readonly destroyRef = inject(DestroyRef);

  readonly data = signal<Beneficiaries | null>(null);
  readonly loading = signal(true);
  readonly loadFailed = signal(false);
  readonly showModal = signal(false);
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);
  readonly successMsg = signal<string | null>(null);
  private readonly showSuccess = timedMessage(this.successMsg, this.destroyRef);

  /** Active, living family members: the only people who may be chosen. */
  readonly candidates = signal<DependantRecord[]>([]);
  readonly form = new FormRecord<FormControl<number | null>>({});
  private readonly totalHundredths = signal(0);
  readonly total = computed(() => this.totalHundredths() / 100);
  /** Exactly 100%, or nothing filled in (which clears the list). */
  readonly totalOk = computed(
    () => this.totalHundredths() === 10000 || this.totalHundredths() === 0,
  );

  readonly discard = new DiscardPrompt(() => this.showModal() && this.form.dirty);

  readonly rows = computed(() =>
    (this.data()?.beneficiaries ?? []).map((b) => ({ ...b, name: fullName(b) })),
  );

  constructor() {
    this.form.valueChanges
      .pipe(takeUntilDestroyed())
      .subscribe(() => this.totalHundredths.set(this.sumOfForm()));
  }

  ngOnInit(): void {
    this.load();
  }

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

  /** Loads the family fresh (it may have changed on this tab) and fills one share box per eligible member. */
  openEdit(): void {
    this.error.set(null);
    this.info
      .getAll<DependantRecord>(this.employeeId(), 'dependants')
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          const held = new Map(
            (this.data()?.beneficiaries ?? []).map((b) => [b.dependantId, b.sharePercent]),
          );
          const eligible = res.data.filter((d) => d.isActive && d.isAlive !== false);
          for (const name of Object.keys(this.form.controls)) this.form.removeControl(name);
          for (const d of eligible) {
            this.form.addControl(
              String(d.id),
              new FormControl<number | null>(held.get(d.id) ?? null, [
                Validators.min(0),
                Validators.max(100),
              ]),
            );
          }
          this.candidates.set(eligible);
          this.totalHundredths.set(this.sumOfForm());
          this.form.markAsPristine();
          this.showModal.set(true);
        },
        error: (err: HttpErrorResponse) => this.error.set(getHttpErrorMessage(this.translate, err)),
      });
  }

  onSave(): void {
    if (this.saving() || !this.totalOk() || this.form.invalid) return;
    const shares: BeneficiaryShare[] = Object.entries(this.form.getRawValue())
      .filter((entry): entry is [string, number] => entry[1] !== null && entry[1] > 0)
      .map(([id, sharePercent]) => ({ dependantId: Number(id), sharePercent }));
    this.saving.set(true);
    this.error.set(null);
    this.svc
      .save(this.employeeId(), { shares })
      .pipe(
        finalize(() => this.saving.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (res) => {
          this.data.set(res.data);
          this.closeModal();
          this.showSuccess(this.translate.instant('employee.beneficiaries.saved'));
        },
        error: (err: HttpErrorResponse) => this.error.set(this.messageOf(err)),
      });
  }

  /** Cancel, the X and Escape: ask first when something was typed. */
  requestClose(): void {
    this.discard.request(() => this.closeModal());
  }

  closeModal(): void {
    this.showModal.set(false);
    this.discard.keep();
    this.form.markAsPristine();
    this.error.set(null);
  }

  private sumOfForm(): number {
    return Object.values(this.form.getRawValue()).reduce(
      (sum: number, v) => sum + hundredths(v),
      0,
    );
  }

  /** A business-rule refusal is shown in the user's language by its ruleCode; anything else by HTTP status. */
  private messageOf(err: HttpErrorResponse): string {
    const rule: unknown = err.error?.errors?.ruleCode;
    if (typeof rule === 'string') {
      const key = `employee.beneficiaries.errors.rules.${rule}`;
      const text = this.translate.instant(key);
      if (text !== key) return text;
    }
    return getHttpErrorMessage(this.translate, err);
  }
}

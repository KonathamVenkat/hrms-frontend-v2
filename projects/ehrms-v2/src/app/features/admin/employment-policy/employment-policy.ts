import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  OnInit,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { HttpErrorResponse } from '@angular/common/http';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { finalize } from 'rxjs';

import { getHttpErrorMessage } from '../../../core/utils/http-error-message';
import { timedMessage } from '../../../core/utils/timed-message';
import { EmploymentPolicy, EmploymentPolicyService } from './employment-policy.service';

/** Admin > Employment Policy (go-live list M6): the retirement age every retirement date is based on. HR_ADMIN only. */
@Component({
  selector: 'app-employment-policy',
  imports: [ReactiveFormsModule, TranslatePipe],
  templateUrl: './employment-policy.html',
  styleUrl: './employment-policy.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(window:beforeunload)': 'onBeforeUnload($event)' },
})
export class EmploymentPolicyPage implements OnInit {
  private readonly svc = inject(EmploymentPolicyService);
  private readonly translate = inject(TranslateService);
  private readonly destroyRef = inject(DestroyRef);

  readonly policy = signal<EmploymentPolicy | null>(null);
  readonly loading = signal(true);
  readonly loadFailed = signal(false);
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);
  readonly successMsg = signal<string | null>(null);
  private readonly showSuccess = timedMessage(this.successMsg, this.destroyRef);

  readonly form = new FormGroup({
    retirementAge: new FormControl<number | null>(null, [
      Validators.required,
      Validators.min(50),
      Validators.max(75),
    ]),
  });

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.loadFailed.set(false);
    this.svc
      .get()
      .pipe(
        finalize(() => this.loading.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (res) => this.show(res.data),
        error: () => this.loadFailed.set(true),
      });
  }

  onSave(): void {
    const version = this.policy()?.version;
    const age = this.form.controls.retirementAge.value;
    this.form.markAllAsTouched();
    if (this.saving() || this.form.invalid || age === null || version === undefined) return;
    this.saving.set(true);
    this.error.set(null);
    this.svc
      .update(age, version)
      .pipe(
        finalize(() => this.saving.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (res) => {
          this.show(res.data);
          this.showSuccess(this.translate.instant('admin.employmentPolicy.saved'));
        },
        error: (err: HttpErrorResponse) =>
          this.error.set(
            getHttpErrorMessage(this.translate, err, {
              409: this.translate.instant('employee.info.errors.stale'),
            }),
          ),
      });
  }

  /** A successful save resets the form, so only an unsaved edit counts. */
  hasUnsavedChanges(): boolean {
    return this.form.dirty;
  }

  onBeforeUnload(event: Event): void {
    if (this.hasUnsavedChanges()) event.preventDefault();
  }

  private show(p: EmploymentPolicy): void {
    this.policy.set(p);
    this.form.reset({ retirementAge: p.retirementAge });
  }
}

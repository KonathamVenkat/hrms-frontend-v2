import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { MatCardModule } from '@angular/material/card';
import { MatIconModule } from '@angular/material/icon';
import { MatPaginatorModule, PageEvent } from '@angular/material/paginator';
import { TranslatePipe } from '@ngx-translate/core';
import { EMPTY, Subject, catchError, finalize, switchMap } from 'rxjs';

import { formatDisplayDate } from '../../../../core/utils/display-date';
import { LanguageService } from '../../../../core/services/language.service';
import { ExpiringDocument, ExpiringDocumentsService } from './expiring-documents.service';

const PAGE_SIZE = 10;

/**
 * "Expiring soon" on the HR dashboard (go-live list M7): national ID, passport, visa, work permit, residence and
 * contract dates of active employees within 60 days, and expired ones, soonest first. Paged on the server.
 */
@Component({
  selector: 'app-expiring-documents',
  imports: [MatCardModule, MatIconModule, MatPaginatorModule, RouterLink, TranslatePipe],
  templateUrl: './expiring-documents.html',
  styleUrl: './expiring-documents.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ExpiringDocuments implements OnInit {
  private readonly svc = inject(ExpiringDocumentsService);
  private readonly language = inject(LanguageService);
  private readonly destroyRef = inject(DestroyRef);

  readonly pageSize = PAGE_SIZE;
  readonly page = signal(0);
  readonly total = signal(0);
  readonly items = signal<ExpiringDocument[]>([]);
  readonly loading = signal(true);
  readonly loadFailed = signal(false);

  readonly rows = computed(() => {
    const lang = this.language.currentLang();
    return this.items().map((d) => ({
      ...d,
      key: `${d.employeeId}-${d.documentType}`,
      date: formatDisplayDate(d.expiryDate, lang),
      days: Math.abs(d.daysLeft),
    }));
  });

  /** switchMap: a later page request cancels an earlier one, so an out-of-order answer is never shown. */
  private readonly requests = new Subject<number>();

  constructor() {
    this.requests
      .pipe(
        switchMap((page) => {
          this.loading.set(true);
          this.loadFailed.set(false);
          return this.svc.list(page, PAGE_SIZE).pipe(
            // Caught here so one failure does not end the stream: Retry and paging keep working.
            catchError(() => {
              this.loadFailed.set(true);
              return EMPTY;
            }),
            finalize(() => this.loading.set(false)),
          );
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((res) => {
        this.items.set(res.data.content);
        this.total.set(res.data.totalElements);
      });
  }

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.requests.next(this.page());
  }

  onPage(event: Pick<PageEvent, 'pageIndex'>): void {
    this.page.set(event.pageIndex);
    this.load();
  }
}

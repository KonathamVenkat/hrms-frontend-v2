import { TestBed } from '@angular/core/testing';
import { HttpErrorResponse } from '@angular/common/http';
import { provideRouter } from '@angular/router';
import { provideTranslateService } from '@ngx-translate/core';
import { of, throwError } from 'rxjs';

import { ExpiringDocuments } from './expiring-documents';
import { ExpiringDocumentsService, ExpiringPage } from './expiring-documents.service';

const page = (content: ExpiringPage['content'], totalElements = content.length) =>
  of({
    success: true,
    message: '',
    statusCode: 200,
    data: { content, totalElements, number: 0, size: 10 },
  });

const rows: ExpiringPage['content'] = [
  {
    employeeId: 5,
    employeeCode: 'EMP-2026-000005',
    employeeName: 'Deng Garang',
    documentType: 'PASSPORT',
    expiryDate: '2026-11-27',
    daysLeft: -5,
    expired: true,
  },
  {
    employeeId: 6,
    employeeCode: 'EMP-2026-000006',
    employeeName: 'Rose Lado',
    documentType: 'VISA',
    expiryDate: '2027-01-01',
    daysLeft: 30,
    expired: false,
  },
];

function setup(list: ReturnType<typeof vi.fn>) {
  TestBed.configureTestingModule({
    imports: [ExpiringDocuments],
    providers: [
      provideRouter([]),
      provideTranslateService(),
      { provide: ExpiringDocumentsService, useValue: { list } },
    ],
  });
  const fixture = TestBed.createComponent(ExpiringDocuments);
  fixture.detectChanges();
  return { fixture, comp: fixture.componentInstance, el: fixture.nativeElement as HTMLElement };
}

describe('ExpiringDocuments', () => {
  it('lists each document with a text status, expired ones marked in words, and links to the employee', () => {
    const { el } = setup(vi.fn(() => page(rows)));

    const trs = el.querySelectorAll('tbody tr');
    expect(trs.length).toBe(2);
    expect(trs[0].querySelector('.status-expired')).not.toBeNull();
    expect(trs[1].querySelector('.status-soon')).not.toBeNull();
    expect(trs[0].querySelector('a')?.getAttribute('href')).toContain('/5');
    expect(el.querySelectorAll('th[scope="col"]').length).toBeGreaterThan(0);
  });

  it('asks the server for the first page of ten', () => {
    const list = vi.fn(() => page(rows));
    setup(list);
    expect(list).toHaveBeenCalledWith(0, 10);
  });

  it('loads another page from the server when the paginator changes', () => {
    const list = vi.fn(() => page(rows, 25));
    const { comp } = setup(list);

    comp.onPage({ pageIndex: 2 });

    expect(list).toHaveBeenLastCalledWith(2, 10);
  });

  it('shows the empty state when nothing expires soon', () => {
    const { el } = setup(vi.fn(() => page([])));
    expect(el.querySelector('.empty-state')).not.toBeNull();
    expect(el.querySelector('table')).toBeNull();
  });

  it('shows an error with a retry that loads again', () => {
    const list = vi.fn(() => throwError(() => new HttpErrorResponse({ status: 500 })));
    const { el } = setup(list);

    el.querySelector<HTMLButtonElement>('.btn-retry')?.click();

    expect(list).toHaveBeenCalledTimes(2);
  });
});

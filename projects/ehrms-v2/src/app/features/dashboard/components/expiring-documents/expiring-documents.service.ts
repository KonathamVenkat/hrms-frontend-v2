import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../../../environments/environment';
import { ApiResponse } from '../../../employee/models/job-details.model';

export type ExpiringDocumentType =
  | 'NATIONAL_ID'
  | 'PASSPORT'
  | 'VISA'
  | 'WORK_PERMIT'
  | 'RESIDENCE'
  | 'CONTRACT';

/** One row of "Expiring soon" (go-live list M7), mirroring ExpiringDocumentResponse. */
export interface ExpiringDocument {
  employeeId: number;
  employeeCode: string;
  employeeName: string;
  documentType: ExpiringDocumentType;
  expiryDate: string; // YYYY-MM-DD
  daysLeft: number; // negative once expired
  expired: boolean;
}

export interface ExpiringPage {
  content: ExpiringDocument[];
  totalElements: number;
  number: number;
  size: number;
}

/** HTTP for GET /api/v1/employees/expiring-documents (HR_ADMIN and HR_MANAGER). Paging is server-side. */
@Injectable({ providedIn: 'root' })
export class ExpiringDocumentsService {
  private http = inject(HttpClient);

  list(page: number, size: number): Observable<ApiResponse<ExpiringPage>> {
    const params = new HttpParams().set('page', page).set('size', size);
    return this.http.get<ApiResponse<ExpiringPage>>(
      `${environment.serviceUrl}/api/v1/employees/expiring-documents`,
      { params },
    );
  }
}

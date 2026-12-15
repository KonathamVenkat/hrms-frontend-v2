import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { ApiResponse } from '../models/job-details.model';
import { ExitDetails, ExitDetailsRequest } from '../models/exit-details.model';

/** HTTP for /api/v1/employees/{id}/exit-details: read (HR staff), replace (HR_ADMIN). */
@Injectable({ providedIn: 'root' })
export class ExitDetailsService {
  private http = inject(HttpClient);

  private url(employeeId: number): string {
    return `${environment.serviceUrl}/api/v1/employees/${employeeId}/exit-details`;
  }

  get(employeeId: number): Observable<ApiResponse<ExitDetails>> {
    return this.http.get<ApiResponse<ExitDetails>>(this.url(employeeId));
  }

  save(employeeId: number, request: ExitDetailsRequest): Observable<ApiResponse<ExitDetails>> {
    return this.http.put<ApiResponse<ExitDetails>>(this.url(employeeId), request);
  }
}

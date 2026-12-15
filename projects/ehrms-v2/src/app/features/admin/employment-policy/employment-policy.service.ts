import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { ApiResponse } from '../../employee/models/job-details.model';

/** The company's employment policy (go-live list M6), mirroring EmploymentPolicyResponse. */
export interface EmploymentPolicy {
  retirementAge: number;
  /** Absent only before V36 inserted the row (then the default applies and cannot be saved). */
  version?: number;
}

/** HTTP for /api/v1/employment-policy: read (anyone signed in), change (HR_ADMIN only). */
@Injectable({ providedIn: 'root' })
export class EmploymentPolicyService {
  private http = inject(HttpClient);
  private readonly url = `${environment.serviceUrl}/api/v1/employment-policy`;

  get(): Observable<ApiResponse<EmploymentPolicy>> {
    return this.http.get<ApiResponse<EmploymentPolicy>>(this.url);
  }

  update(retirementAge: number, version: number): Observable<ApiResponse<EmploymentPolicy>> {
    return this.http.put<ApiResponse<EmploymentPolicy>>(this.url, { retirementAge, version });
  }
}

import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { ApiResponse } from '../models/job-details.model';
import { Beneficiaries, BeneficiariesRequest } from '../models/beneficiary.model';

/** HTTP for /api/v1/employees/{id}/beneficiaries: read (HR staff or the employee), replace (HR_ADMIN only). */
@Injectable({ providedIn: 'root' })
export class BeneficiaryService {
  private http = inject(HttpClient);

  private url(employeeId: number): string {
    return `${environment.serviceUrl}/api/v1/employees/${employeeId}/beneficiaries`;
  }

  get(employeeId: number): Observable<ApiResponse<Beneficiaries>> {
    return this.http.get<ApiResponse<Beneficiaries>>(this.url(employeeId));
  }

  save(employeeId: number, request: BeneficiariesRequest): Observable<ApiResponse<Beneficiaries>> {
    return this.http.put<ApiResponse<Beneficiaries>>(this.url(employeeId), request);
  }
}

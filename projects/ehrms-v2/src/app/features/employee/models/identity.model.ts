export interface IdentityInfo {
  employeeIdentityId?: number;
  employeeId: number;
  nationalId?: string;
  nationalIdType?: string;
  nationalIdIssueDate?: string; // YYYY-MM-DD
  nationalIdIssuePlace?: string;
  nationalIdExpiryDate?: string;
  nationalIdExpiringSoon?: boolean; // computed by backend: within 60 days, not yet expired
  residenceDate?: string;
  residencePlace?: string;
  residenceValidUntil?: string;
  passportNumber?: string;
  passportIssueDate?: string;
  passportExpiryDate?: string;
  passportIssuePlace?: string;
  passportExpiringSoon?: boolean; // computed by backend: within 60 days, not yet expired
  taxId?: string;
  socialSecurityNumber?: string;
  drivingLicenseNumber?: string;
  visaNumber?: string;
  visaType?: string;
  visaIssueDate?: string; // YYYY-MM-DD
  visaExpiryDate?: string;
  visaExpiringSoon?: boolean; // computed by backend
  workPermitNumber?: string;
  workPermitExpiry?: string;
  workPermitExpiringSoon?: boolean; // computed by backend
  biometricId?: string;
  masked?: boolean; // true: numbers are masked by the backend (last 4 only); read-only view
  version?: number;
  createdBy?: string;
  updatedBy?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface IdentityInfoRequest {
  nationalId?: string;
  nationalIdType?: string;
  nationalIdIssueDate?: string;
  nationalIdIssuePlace?: string;
  nationalIdExpiryDate?: string;
  residenceDate?: string;
  residencePlace?: string;
  residenceValidUntil?: string;
  passportNumber?: string;
  passportIssueDate?: string;
  passportExpiryDate?: string;
  passportIssuePlace?: string;
  taxId?: string;
  socialSecurityNumber?: string;
  drivingLicenseNumber?: string;
  visaNumber?: string;
  visaType?: string;
  visaIssueDate?: string;
  visaExpiryDate?: string;
  workPermitNumber?: string;
  workPermitExpiry?: string;
  biometricId?: string;
  /** The version the form was opened with. */
  version?: number;
}

export interface ApiResponse<T> {
  success: boolean;
  message: string;
  data: T;
  statusCode: number;
}

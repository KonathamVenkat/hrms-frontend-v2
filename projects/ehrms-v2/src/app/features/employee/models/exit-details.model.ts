/** Exit details of one employee (go-live list M5), mirroring ExitDetailsResponse. HR staff only. */
export type ClearanceStatus = 'PENDING' | 'CLEARED';

export interface ExitDetails {
  employeeId: number;
  lastWorkingDate?: string; // YYYY-MM-DD
  exitDate?: string;
  exitReason?: string;
  clearanceStatus?: ClearanceStatus;
  eligibleForRehire?: boolean;
  version: number;
}

/** The whole set replaces the stored one; `null` clears a value. HR_ADMIN only. */
export interface ExitDetailsRequest {
  lastWorkingDate: string | null;
  exitDate: string | null;
  exitReason: string | null;
  clearanceStatus: ClearanceStatus | null;
  eligibleForRehire: boolean | null;
  version: number;
}

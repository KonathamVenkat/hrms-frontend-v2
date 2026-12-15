/** Beneficiaries of end-of-service and death benefits (go-live list M4), mirroring BeneficiariesResponse. */
export interface Beneficiary {
  dependantId: number;
  firstName: string;
  middleName?: string;
  lastName?: string;
  fourthName?: string;
  relationName?: string;
  relationNameAr?: string;
  sharePercent: number;
  /** False when the family member was deactivated or marked deceased after the share was saved. */
  eligible: boolean;
}

export interface Beneficiaries {
  beneficiaries: Beneficiary[];
  totalPercent: number;
  /** True only when the shares add up to exactly 100 and every holder is still an active, living family member. */
  complete: boolean;
}

export interface BeneficiaryShare {
  dependantId: number;
  sharePercent: number;
}

/** The whole set; it replaces the shares held before. An empty list clears them. HR_ADMIN only. */
export interface BeneficiariesRequest {
  shares: BeneficiaryShare[];
}

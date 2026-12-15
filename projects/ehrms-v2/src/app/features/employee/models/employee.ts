export interface DepartmentLookup {
  id: number;
  code: string;
  name: string;
  nameAr: string;
}

/** GET /api/v1/departments/{id}/managers: who can be reporting or functional manager there. */
export interface ManagerLookup {
  employeeId: number;
  employeeCode: string;
  fullNameEn: string;
  designationTitle: string;
  gradeLevel: string;
}

/** One active section of a department, for the cascading dropdown (GET /api/v1/sections/lookup/by-department/{id}). */
export interface SectionLookup {
  id: number;
  code: string;
  name: string;
  nameAr: string;
  departmentId: number;
}

export interface DesignationLookup {
  id: number;
  code: string;
  title: string;
  titleAr: string;
  gradeLevel: string;
  /** The profession of the designation; absent when it has none. */
  professionId?: number;
  departmentId: number;
}

export interface CreateEmployeePayload {
  // Personal
  firstName: string;
  firstNameAr: string;
  middleName?: string;
  middleNameAr?: string;
  fourthName?: string;
  fourthNameAr?: string;
  lastName: string;
  lastNameAr: string;
  dateOfBirth: string;
  placeOfBirth?: string;
  /** HR notes; the backend leaves them out when the employee reads their own record. */
  notes?: string;
  gender: string;
  bloodGroup?: string;
  maritalStatus?: string;
  /** NATIONALITIES / RELIGIONS master ids; null = none. */
  nationalityId?: number | null;
  religionId?: number | null;
  // Contact
  /** Optional: null when the employee has none. */
  personalEmail?: string | null;
  workEmail?: string;
  personalPhone?: string;
  workPhone?: string;
  // Employment
  hireDate: string;
  probationEndDate?: string;
  confirmationDate?: string;
  employmentType?: string;
  employmentStatus?: string;
  // Auth
  username: string;
  password: string;
  role: string;
}

/** Update payload: no username/password (not changeable here) or workEmail (immutable). */
export interface UpdateEmployeePayload extends Omit<
  CreateEmployeePayload,
  'username' | 'password' | 'workEmail' | 'role'
> {
  profilePhotoUrl?: string;
  /** Sent only by an HR_ADMIN; the backend rejects a role change from anyone else. */
  role?: string;
  /** The version the form was loaded with; the backend answers 409 if someone saved in between. */
  version?: number;
}

/** GET /employees/{id}/completeness: which profile tabs already hold the records the guided flow requires. */
export interface EmployeeCompleteness {
  job: boolean;
  addresses: boolean;
  identity: boolean;
  /** Only sent to an HR_ADMIN (the one role that adds them); left out for everyone else. */
  bank?: boolean;
  documents?: boolean;
  family: boolean;
  qualifications: boolean;
  experience: boolean;
}

/**
 * What GET /employees/{id} returns (EmployeeDetailResponse). The backend omits null fields,
 * so anything that can be empty is optional here.
 */
export interface EmployeeDetailData {
  employeeId: number;
  employeeCode: string;
  firstName: string;
  firstNameAr: string;
  middleName?: string;
  middleNameAr?: string;
  fourthName?: string;
  fourthNameAr?: string;
  lastName: string;
  lastNameAr: string;
  fullNameEn: string;
  fullNameAr: string;
  dateOfBirth: string;
  /** Date of birth plus the company's retirement age (go-live list M6); absent without a date of birth. */
  retirementDate?: string;
  placeOfBirth?: string;
  /** HR notes; the backend leaves them out when the employee reads their own record. */
  notes?: string;
  gender: string;
  bloodGroup?: string;
  maritalStatus?: string;
  nationalityId?: number;
  /** The nationality's English name from the master. */
  nationality?: string;
  nationalityNameAr?: string;
  religionId?: number;
  /** The religion's English name from the master. */
  religion?: string;
  religionNameAr?: string;
  profilePhotoUrl?: string;
  /** Absent when the employee has none. */
  personalEmail?: string;
  workEmail: string;
  personalPhone?: string;
  workPhone?: string;
  hireDate: string;
  probationEndDate?: string;
  confirmationDate?: string;
  employmentStatus: string;
  employmentType: string;
  isActive: boolean;
  departmentId?: number;
  departmentName?: string;
  departmentCode?: string;
  departmentNameAr?: string;
  designationId?: number;
  designationTitle?: string;
  designationTitleAr?: string;
  designationCode?: string;
  gradeLevel?: string;
  /** The linked login's role; absent when the employee has no login. */
  role?: string;
  /** Optimistic-lock version; send it back on update. */
  version?: number;
  createdBy?: string;
  createdAt?: string;
  updatedBy?: string;
  updatedAt?: string;
}

export interface EmployeeQueryParams {
  search?: string;
  departmentId?: number;
  employmentStatus?: string;
  employmentType?: string;
  gender?: string;
  /** Omit entirely for the active-only default; pass `null` explicitly for "all" (active + inactive). */
  isActive?: boolean | null;
  page?: number;
  size?: number;
  sortBy?: string;
  sortDir?: string;
}

export interface Employee {
  employeeId: number;
  employeeCode: string;
  firstName: string;
  lastName: string;
  fullNameEn: string;
  firstNameAr: string;
  lastNameAr: string;
  gender: string;
  workEmail: string;
  workPhone?: string;
  personalPhone?: string;
  profilePhotoUrl?: string;
  employmentStatus: string;
  employmentType: string;
  nationality?: string;
  hireDate: string;
  isActive: boolean;
  departmentId?: number;
  departmentName?: string;
  departmentCode?: string;
  designationId?: number;
  designationTitle?: string;
  gradeLevel?: string;
}

/** What POST /employees returns (EmployeeResponse): the id is `id`, not `employeeId`. */
export interface CreatedEmployee extends Omit<Employee, 'employeeId' | 'designationTitle'> {
  id: number;
}

export interface EmployeeFilter {
  search: string;
  departmentId: number | null;
  employmentStatus: string;
  employmentType: string;
  gender: string;
  isActive: boolean | null;
}

export interface EmployeePage {
  content: Employee[];
  totalPages: number;
  totalElements: number;
  size: number;
  number: number;
  first: boolean;
  last: boolean;
}

export interface ApiResponse<T> {
  success: boolean;
  message: string;
  data: T;
  statusCode: number;
  timestamp?: string;
}

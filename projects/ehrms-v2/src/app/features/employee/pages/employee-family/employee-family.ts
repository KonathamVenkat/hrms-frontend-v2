import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { EmployeeBeneficiaries } from '../../components/employee-beneficiaries/employee-beneficiaries';
import { EmployeeInfoSection } from '../../components/employee-info-section/employee-info-section';
import { InfoSectionsTab } from '../../components/employee-info-section/info-sections-tab';
import {
  DEPENDANTS,
  EMERGENCY_CONTACTS,
} from '../../components/employee-info-section/employee-info.config';

/** The Family tab of the employee detail page: dependants, emergency contacts and beneficiaries. */
@Component({
  selector: 'app-employee-family',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [EmployeeBeneficiaries, EmployeeInfoSection],
  template: `
    <app-employee-info-section
      [config]="dependants"
      [employeeId]="employeeId()"
      [readOnly]="readOnly()"
    />
    <app-employee-info-section
      [config]="emergencyContacts"
      [employeeId]="employeeId()"
      [readOnly]="readOnly()"
    />
    <app-employee-beneficiaries [employeeId]="employeeId()" [canEdit]="canEditBeneficiaries()" />
  `,
})
export class EmployeeFamily extends InfoSectionsTab {
  protected readonly dependants = DEPENDANTS;
  protected readonly emergencyContacts = EMERGENCY_CONTACTS;
  /** Beneficiary shares are changed by HR_ADMIN only (the server enforces it too). */
  readonly canEditBeneficiaries = input(false);
}

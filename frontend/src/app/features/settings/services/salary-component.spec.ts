import { TestBed } from '@angular/core/testing';

import { SalaryComponent } from './salary-component';

describe('SalaryComponent', () => {
  let service: SalaryComponent;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(SalaryComponent);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });
});

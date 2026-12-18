import { ComponentFixture, TestBed } from '@angular/core/testing';

import { SalaryComponentsMaster } from './salary-components-master';

describe('SalaryComponentsMaster', () => {
  let component: SalaryComponentsMaster;
  let fixture: ComponentFixture<SalaryComponentsMaster>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [SalaryComponentsMaster],
    }).compileComponents();

    fixture = TestBed.createComponent(SalaryComponentsMaster);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});

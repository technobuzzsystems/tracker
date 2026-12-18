import { ComponentFixture, TestBed } from '@angular/core/testing';

import { OvertimeRequests } from './overtime-requests';

describe('OvertimeRequests', () => {
  let component: OvertimeRequests;
  let fixture: ComponentFixture<OvertimeRequests>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [OvertimeRequests],
    }).compileComponents();

    fixture = TestBed.createComponent(OvertimeRequests);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});

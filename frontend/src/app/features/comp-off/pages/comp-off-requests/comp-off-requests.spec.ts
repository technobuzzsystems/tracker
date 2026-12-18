import { ComponentFixture, TestBed } from '@angular/core/testing';

import { CompOffRequests } from './comp-off-requests';

describe('CompOffRequests', () => {
  let component: CompOffRequests;
  let fixture: ComponentFixture<CompOffRequests>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [CompOffRequests],
    }).compileComponents();

    fixture = TestBed.createComponent(CompOffRequests);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});

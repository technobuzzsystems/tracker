import { ComponentFixture, TestBed } from '@angular/core/testing';

import { DmsDashboard } from './dms-dashboard';

describe('DmsDashboard', () => {
  let component: DmsDashboard;
  let fixture: ComponentFixture<DmsDashboard>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [DmsDashboard],
    }).compileComponents();

    fixture = TestBed.createComponent(DmsDashboard);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});

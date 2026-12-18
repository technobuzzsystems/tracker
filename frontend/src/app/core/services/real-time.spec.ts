import { TestBed } from '@angular/core/testing';

import { RealTime } from './real-time';

describe('RealTime', () => {
  let service: RealTime;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(RealTime);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });
});

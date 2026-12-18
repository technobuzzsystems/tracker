import { TestBed } from '@angular/core/testing';

import { Overtime } from './overtime';

describe('Overtime', () => {
  let service: Overtime;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(Overtime);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });
});

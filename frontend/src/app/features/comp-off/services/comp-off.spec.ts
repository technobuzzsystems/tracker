import { TestBed } from '@angular/core/testing';

import { CompOff } from './comp-off';

describe('CompOff', () => {
  let service: CompOff;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(CompOff);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });
});

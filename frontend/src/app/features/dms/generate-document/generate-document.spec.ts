import { ComponentFixture, TestBed } from '@angular/core/testing';

import { GenerateDocument } from './generate-document';

describe('GenerateDocument', () => {
  let component: GenerateDocument;
  let fixture: ComponentFixture<GenerateDocument>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [GenerateDocument],
    }).compileComponents();

    fixture = TestBed.createComponent(GenerateDocument);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});

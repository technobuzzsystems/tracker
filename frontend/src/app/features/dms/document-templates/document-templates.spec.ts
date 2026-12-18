import { ComponentFixture, TestBed } from '@angular/core/testing';

import { DocumentTemplates } from './document-templates';

describe('DocumentTemplates', () => {
  let component: DocumentTemplates;
  let fixture: ComponentFixture<DocumentTemplates>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [DocumentTemplates],
    }).compileComponents();

    fixture = TestBed.createComponent(DocumentTemplates);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});

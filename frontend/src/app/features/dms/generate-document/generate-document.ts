import { Component, OnInit, inject, DestroyRef, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterModule } from '@angular/router';
import { HttpClient } from '@angular/common/http';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { EmployeeService } from '../../employees/services/employee.service';
import { environment } from '../../../../environments/environment';

@Component({
  selector: 'app-generate-document',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule],
  templateUrl: './generate-document.html',
  styleUrl: './generate-document.scss'
})
export class GenerateDocument implements OnInit {
  private employeeService = inject(EmployeeService);
  private destroyRef = inject(DestroyRef);
  private router = inject(Router);
  private cdr = inject(ChangeDetectorRef);
  private http = inject(HttpClient);

  step = 1;
  selectedEmployee = '';
  selectedTemplate = '';
  companyLogo = '';
  digitalSignature = '';
  editableHtmlContent = '';

  employees: any[] = [];
  templates: any[] = [];

  get selectedEmployeeName() {
    return this.employees.find(e => e.id == this.selectedEmployee)?.name || 'Employee';
  }

  get selectedTemplateData() {
    return this.templates.find(t => t.id == this.selectedTemplate);
  }

  onTemplateChange() {
    this.editableHtmlContent = this.selectedTemplateData?.html_content || '<p>Type your letter content here...</p>';
    this.cdr.markForCheck();
  }

  constructor() {}

  ngOnInit(): void {
    this.fetchEmployees();
    
    const defaultTemplates = [
      { 
        id: 1, 
        name: 'Standard Offer Letter', 
        category: 'Recruitment', 
        is_active: true, 
        updated_at: new Date(),
        html_content: `
          <div style="font-family: Arial, sans-serif; line-height: 1.6; color: #333; max-width: 800px; margin: 0 auto; padding: 20px;">
            <h2 style="text-align: center; color: #2c3e50; border-bottom: 2px solid #3498db; padding-bottom: 10px;">Offer of Employment</h2>
            <p style="text-align: right; color: #7f8c8d;">Date: {{ currentDate }}</p>
            <p><strong>Dear {{ employeeName }},</strong></p>
            <p>We are thrilled to offer you the position at our company. Your skills and experience will be an ideal fit for our team.</p>
            <h4 style="color: #2980b9;">Role Details:</h4>
            <ul>
              <li><strong>Position:</strong> {{ designation }}</li>
              <li><strong>Department:</strong> {{ department }}</li>
              <li><strong>Start Date:</strong> {{ joiningDate }}</li>
            </ul>
            <h4 style="color: #2980b9;">Compensation & Benefits:</h4>
            <p>Your starting base salary will be provided as per company standards, payable on a monthly basis. You will also be eligible for our comprehensive benefits package which includes health insurance, paid time off, and performance bonuses.</p>
            <p>Please review the attached terms and conditions of employment. If you choose to accept this offer, please sign and return this letter by the end of the week.</p>
            <p>We look forward to welcoming you to the team!</p>
            <br>
            <p>Sincerely,</p>
            <p><strong>Human Resources Department</strong></p>
          </div>
        `
      },
      { 
        id: 2, 
        name: 'Promotion Letter', 
        category: 'Employment', 
        is_active: true, 
        updated_at: new Date(),
        html_content: `
          <div style="font-family: Arial, sans-serif; line-height: 1.6; color: #333; max-width: 800px; margin: 0 auto; padding: 20px;">
            <h2 style="text-align: center; color: #27ae60; border-bottom: 2px solid #2ecc71; padding-bottom: 10px;">Promotion Notification</h2>
            <p style="text-align: right; color: #7f8c8d;">Date: {{ currentDate }}</p>
            <p><strong>Dear {{ employeeName }},</strong></p>
            <p>Congratulations! We are delighted to inform you that you have been promoted to the role of <strong>{{ designation }}</strong> within the <strong>{{ department }}</strong> department.</p>
            <p>Over the past year, your dedication, hard work, and exceptional contributions have not gone unnoticed. Management has been incredibly impressed with your performance and leadership qualities.</p>
            <p>This promotion comes with new responsibilities and an updated compensation package which HR will discuss with you shortly. Your new role is effective immediately.</p>
            <p>Thank you for your continuous commitment to our company's success. We expect great things from you in this new position!</p>
            <br>
            <p>Warm regards,</p>
            <p><strong>Management Team</strong></p>
          </div>
        `
      }
    ];

    const saved = localStorage.getItem('dms_templates');
    if (saved) {
      const parsed = JSON.parse(saved);
      // Merge: replace older defaults with rich HTML, keep user created ones
      this.templates = parsed.map((t: any) => {
        if (t.id === 1 || t.id === 2 || t.id === 3 || t.id === 4) {
          const def = defaultTemplates.find(d => d.id === t.id);
          if (def) return def;
        }
        return t;
      });
      // If default ones were missing, add them
      defaultTemplates.forEach(dt => {
        if (!this.templates.find((t: any) => t.id === dt.id)) {
          this.templates.push(dt);
        }
      });
    } else {
      this.templates = defaultTemplates;
    }
  }

  onLogoSelected(event: any) {
    const file = event.target.files[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (e: any) => {
        this.companyLogo = e.target.result;
        this.cdr.markForCheck();
      };
      reader.readAsDataURL(file);
    }
  }

  onSignatureSelected(event: any) {
    const file = event.target.files[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (e: any) => {
        this.digitalSignature = e.target.result;
        this.cdr.markForCheck();
      };
      reader.readAsDataURL(file);
    }
  }

  fetchEmployees() {
    // Fetch all records, effectively disabling pagination for the dropdown by requesting a high limit
    this.employeeService.getAll({ page: 1, limit: 1000 })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          let emps = res?.data?.employees || [];
          if (emps.length > 0) {
            this.employees = emps.map((emp: any) => ({
              id: emp.id || emp.employee_id || emp.employee_code,
              name: `${emp.first_name} ${emp.last_name}`
            }));
          } else {
            this.loadMockEmployees();
          }
          this.cdr.markForCheck();
        },
        error: (err) => {
          console.error('Failed to fetch employees via service:', err);
          this.loadMockEmployees();
          this.cdr.markForCheck();
        }
      });
  }

  loadMockEmployees() {
    this.employees = [
      { id: '1', name: 'John Doe (Mock)' },
      { id: '2', name: 'Jane Smith (Mock)' },
      { id: '3', name: 'Michael Scott (Mock)' }
    ];
    this.cdr.markForCheck();
  }

  releaseDocument() {
    let finalHtml = `
      <div style="font-family: 'Inter', 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; padding: 40px; color: #2c3e50; line-height: 1.6; max-width: 800px; margin: 0 auto;">
        <!-- Header / Logo -->
        <div style="display: flex; justify-content: space-between; align-items: center; border-bottom: 2px solid #e0e0e0; padding-bottom: 20px; margin-bottom: 30px;">
          ${this.companyLogo ? `<img src="${this.companyLogo}" style="max-height: 70px;" />` : `<h2 style="margin: 0; color: #2980b9;">${this.selectedTemplateData?.name || 'Company Document'}</h2>`}
          <div style="text-align: right; color: #7f8c8d; font-size: 14px;">
            <p style="margin: 0;">Date: {{ currentDate }}</p>
          </div>
        </div>
        
        <!-- Main Content -->
        <div style="min-height: 300px; font-size: 15px;">
          ${this.editableHtmlContent}
        </div>
        
        <!-- Footer / Signature -->
        <div style="margin-top: 50px; border-top: 1px solid #e0e0e0; padding-top: 30px; display: flex; justify-content: flex-end;">
          ${this.digitalSignature ? `
          <div style="text-align: center;">
            <img src="${this.digitalSignature}" style="max-height: 80px; margin-bottom: 10px;" />
            <p style="margin: 0; border-top: 1px solid #333; padding-top: 5px; font-weight: 600;">Authorized Signatory</p>
          </div>` : `
          <div style="text-align: center;">
            <div style="height: 60px;"></div>
            <p style="margin: 0; border-top: 1px solid #333; padding-top: 5px; width: 200px; font-weight: 600;">Authorized Signatory</p>
          </div>`}
        </div>
      </div>
    `;
    
    const emp = this.employees.find(e => e.id == this.selectedEmployee);
    if (emp) {
      finalHtml = finalHtml.replace(/{{ employeeName }}/g, emp.name);
      finalHtml = finalHtml.replace(/{{ designation }}/g, emp.designation || 'Software Engineer');
      finalHtml = finalHtml.replace(/{{ department }}/g, emp.department || 'Engineering');
      finalHtml = finalHtml.replace(/{{ joiningDate }}/g, emp.joining_date || new Date().toLocaleDateString());
    }
    finalHtml = finalHtml.replace(/{{ currentDate }}/g, new Date().toLocaleDateString());

    const payload = {
      employeeId: this.selectedEmployee,
      templateId: this.selectedTemplate,
      documentName: this.selectedTemplateData?.name || 'Document',
      htmlContent: finalHtml
    };

    this.http.post(`${environment.apiBaseUrl}/dms/generate`, payload).subscribe({
      next: () => {
        alert('Document Released to Employee ESS!');
        this.router.navigate(['/dms']);
      },
      error: (err) => {
        console.error('Failed to generate document:', err);
        alert('Failed to release document. Please check console.');
      }
    });
  }
}

import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { FormsModule } from '@angular/forms';

@Component({
  selector: 'app-document-templates',
  standalone: true,
  imports: [CommonModule, RouterModule, FormsModule],
  templateUrl: './document-templates.html',
  styleUrl: './document-templates.scss'
})
export class DocumentTemplates implements OnInit {
  showModal = false;
  newTemplate = {
    name: '',
    category: 'Recruitment',
    html_content: ''
  };

  templates: any[] = [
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

  constructor() {}

  ngOnInit(): void {
    const saved = localStorage.getItem('dms_templates');
    if (saved) {
      this.templates = JSON.parse(saved);
    }
  }

  openCreateModal() {
    this.newTemplate = { name: '', category: 'Recruitment', html_content: '' };
    this.showModal = true;
  }

  closeModal() {
    this.showModal = false;
  }

  saveTemplate() {
    if (!this.newTemplate.name) return;
    this.templates.unshift({
      id: this.templates.length + 1,
      name: this.newTemplate.name,
      category: this.newTemplate.category,
      html_content: this.newTemplate.html_content,
      is_active: true,
      updated_at: new Date()
    });
    localStorage.setItem('dms_templates', JSON.stringify(this.templates));
    this.closeModal();
  }

  editTemplate(template: any) {
    console.log('Edit', template);
  }
}

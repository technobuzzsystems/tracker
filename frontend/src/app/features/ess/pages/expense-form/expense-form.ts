import { Component, OnInit, inject, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormGroup, Validators, ReactiveFormsModule } from '@angular/forms';
import { Router, RouterModule } from '@angular/router';
import { MatIconModule } from '@angular/material/icon';
import { ReimbursementService } from '../../services/reimbursement.service';

@Component({
  selector: 'app-expense-form',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, RouterModule, MatIconModule],
  templateUrl: './expense-form.html',
  styleUrls: ['./expense-form.scss']
})
export class ExpenseForm implements OnInit {
  private fb = inject(FormBuilder);
  private router = inject(Router);
  private reimbursementService = inject(ReimbursementService);
  private cdr = inject(ChangeDetectorRef);

  expenseForm!: FormGroup;
  categories: any[] = [];
  selectedFile: File | null = null;
  isSubmitting = false;

  ngOnInit(): void {
    this.expenseForm = this.fb.group({
      category_id: ['', Validators.required],
      expense_date: ['', Validators.required],
      amount_claimed: ['', [Validators.required, Validators.min(1)]],
      description: ['', Validators.required]
    });

    this.fetchCategories();
  }

  fetchCategories(): void {
    this.reimbursementService.getCategories().subscribe({
      next: (res) => {
        if (res.success && res.data) {
          this.categories = res.data;
          this.cdr.detectChanges();
        }
      }
    });
  }

  onFileSelected(event: any): void {
    const file = event.target.files[0];
    if (file) {
      this.selectedFile = file;
    }
  }

  onSubmit(): void {
    if (this.expenseForm.invalid) return;

    this.isSubmitting = true;
    const formData = new FormData();
    Object.keys(this.expenseForm.controls).forEach(key => {
      formData.append(key, this.expenseForm.get(key)?.value);
    });

    if (this.selectedFile) {
      formData.append('file', this.selectedFile);
    }

    this.reimbursementService.submitClaim(formData).subscribe({
      next: (res) => {
        this.isSubmitting = false;
        alert('Expense claim submitted successfully!');
        this.router.navigate(['/ess/expenses']);
      },
      error: (err) => {
        this.isSubmitting = false;
        alert(err.error?.message || 'Error submitting claim');
      }
    });
  }
}

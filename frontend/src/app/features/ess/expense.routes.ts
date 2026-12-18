import { Routes } from '@angular/router';
import { ExpenseList } from './pages/expense-list/expense-list';
import { ExpenseForm } from './pages/expense-form/expense-form';

export const expenseRoutes: Routes = [
  { path: '', component: ExpenseList, title: 'My Expenses' },
  { path: 'new', component: ExpenseForm, title: 'New Expense Claim' },
  { path: ':id', component: ExpenseForm, title: 'Edit Expense Claim' },
];

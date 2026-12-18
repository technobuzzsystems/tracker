import { Routes } from '@angular/router';
import { AdminExpenseList } from './admin-expense-list/admin-expense-list';
import { ExpensePolicy } from './expense-policy/expense-policy';

export const adminExpenseRoutes: Routes = [
  { path: 'pending', component: AdminExpenseList, title: 'Pending Expenses' },
  { path: 'policies', component: ExpensePolicy, title: 'Expense Policies' },
  { path: '', redirectTo: 'pending', pathMatch: 'full' }
];

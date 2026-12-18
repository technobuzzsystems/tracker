import { Component, ChangeDetectionStrategy, Input } from '@angular/core';

@Component({
  selector: 'app-not-found',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div style="display:flex;flex-direction:column;align-items:center;justify-content:center;height:60vh;font-family:Roboto,sans-serif;text-align:center">
      <h1 style="font-size:6rem;margin:0;color:#e0e0e0">404</h1>
      <h2 style="color:#3f51b5;margin:0.5rem 0">Page Not Found</h2>
      <p style="color:#666">The page you are looking for does not exist.</p>
      <a routerLink="/dashboard" style="color:#3f51b5;margin-top:1rem">Go to Dashboard</a>
    </div>
  `
})
export class NotFoundComponent {}

import { Component, ChangeDetectionStrategy, Input } from '@angular/core';
import { CommonModule } from '@angular/common';
import { environment } from '../../../environments/environment';

@Component({
  selector: 'app-footer',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule],
  templateUrl: './footer.component.html',
  styleUrls: ['./footer.component.scss']
})
export class FooterComponent {
  @Input() companyName = 'TechnoBuzz Systems';
  @Input() appName = environment.appName;
  @Input() version = environment.version;

  /** Dynamically computed current year — no subscription, no business logic. */
  readonly currentYear = new Date().getFullYear();
}

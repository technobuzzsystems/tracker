import { Component, signal, inject } from '@angular/core';
import { Router, NavigationEnd, RouterOutlet } from '@angular/router';
import { filter } from 'rxjs/operators';
import { AuthService } from './core/services/auth.service';
import { ChatWidgetComponent } from './features/chat/chat-widget/chat-widget.component';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, ChatWidgetComponent],
  templateUrl: './app.html',
  styleUrl: './app.scss'
})
export class App {
  protected readonly title = signal('Siddhivinayak Field Operations');
  readonly authService = inject(AuthService);
  private router = inject(Router);
  readonly hideChatWidget = signal(false);

  constructor() {
    const update = (url: string) => {
      this.hideChatWidget.set(url.startsWith('/tracker') || url.startsWith('/field-tracker'));
    };
    update(this.router.url || '');
    this.router.events
      .pipe(filter((e): e is NavigationEnd => e instanceof NavigationEnd))
      .subscribe((e) => update(e.urlAfterRedirects || e.url));
  }
}

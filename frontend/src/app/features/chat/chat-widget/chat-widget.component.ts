import { Component, ElementRef, HostListener, ViewChild, inject, signal, effect } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ChatService } from '../../../core/services/chat.service';
import { MarkdownPipe } from '../../../shared/pipes/markdown.pipe';

@Component({
  selector: 'app-chat-widget',
  standalone: true,
  imports: [CommonModule, FormsModule, MarkdownPipe],
  templateUrl: './chat-widget.component.html',
  styleUrl: './chat-widget.component.scss'
})
export class ChatWidgetComponent {
  readonly chatService = inject(ChatService);

  readonly isOpen = signal<boolean>(false);
  userInput = signal<string>('');

  @ViewChild('scrollContainer') private scrollContainer?: ElementRef<HTMLDivElement>;
  @ViewChild('messageInput') private messageInput?: ElementRef<HTMLTextAreaElement>;

  constructor() {
    // Auto-scroll when messages change or loading state updates
    effect(() => {
      const msgs = this.chatService.messages();
      const loading = this.chatService.isLoading();
      if (msgs.length > 0 || loading) {
        setTimeout(() => this.scrollToBottom(), 50);
      }
    });
  }

  toggleChat(): void {
    const nextState = !this.isOpen();
    this.isOpen.set(nextState);

    if (nextState) {
      setTimeout(() => {
        this.messageInput?.nativeElement?.focus();
        this.scrollToBottom();
      }, 100);
    }
  }

  closeChat(): void {
    this.isOpen.set(false);
  }

  @HostListener('document:keydown.escape')
  handleEscape(): void {
    if (this.isOpen()) {
      this.closeChat();
    }
  }

  handleKeyDown(event: KeyboardEvent): void {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      this.send();
    }
  }

  send(): void {
    const text = this.userInput().trim();
    if (!text || this.chatService.isLoading()) return;

    this.userInput.set('');
    this.chatService.sendMessage(text).subscribe({
      next: () => this.scrollToBottom(),
      error: () => this.scrollToBottom()
    });
  }

  private scrollToBottom(): void {
    if (this.scrollContainer?.nativeElement) {
      const el = this.scrollContainer.nativeElement;
      el.scrollTop = el.scrollHeight;
    }
  }
}

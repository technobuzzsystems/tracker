import { Injectable, signal, computed, inject } from '@angular/core';
import { BreakpointObserver, Breakpoints } from '@angular/cdk/layout';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router, NavigationEnd } from '@angular/router';
import { filter } from 'rxjs/operators';

const SIDEBAR_STATE_KEY = 'payroll_sidebar_collapsed';

@Injectable({
  providedIn: 'root'
})
export class LayoutService {
  private breakpointObserver = inject(BreakpointObserver);
  private router = inject(Router);

  // ─── Signals ───
  readonly sidebarCollapsed = signal<boolean>(false);
  readonly mobileDrawerOpen = signal<boolean>(false);
  readonly isMobile = signal<boolean>(false);
  readonly isTablet = signal<boolean>(false);

  // ─── Computed ───
  /** Desktop or Tablet where we show the side-nav statically */
  readonly isDesktopOrTablet = computed(() => !this.isMobile());

  constructor() {
    this.restoreSidebarState();
    this.setupBreakpoints();
    this.setupRouteListener();
  }

  // ─── Actions ───

  toggleSidebar(): void {
    if (this.isMobile()) {
      this.mobileDrawerOpen.update(v => !v);
    } else {
      this.sidebarCollapsed.update(v => {
        const newState = !v;
        localStorage.setItem(SIDEBAR_STATE_KEY, JSON.stringify(newState));
        return newState;
      });
    }
  }

  closeMobileDrawer(): void {
    this.mobileDrawerOpen.set(false);
  }

  // ─── Private Helpers ───
  private restoreSidebarState(): void {
    const savedState = localStorage.getItem(SIDEBAR_STATE_KEY);
    if (savedState !== null) {
      this.sidebarCollapsed.set(JSON.parse(savedState));
    }
  }

  private setupBreakpoints(): void {
    // Treat phones and tablets up to 1023px as slide-out drawer mode so the 260px sidebar never squishes content
    const mobileOrTabletDrawerQuery = '(max-width: 1023.98px)';
    this.breakpointObserver.observe([
      mobileOrTabletDrawerQuery,
      Breakpoints.XSmall,
      Breakpoints.Small,
      Breakpoints.Medium,
    ]).pipe(takeUntilDestroyed()).subscribe(() => {
      const isDrawerScreen = this.breakpointObserver.isMatched(mobileOrTabletDrawerQuery);
      this.isMobile.set(isDrawerScreen);
      this.isTablet.set(
        this.breakpointObserver.isMatched(Breakpoints.Small) ||
        this.breakpointObserver.isMatched(Breakpoints.Medium)
      );

      // Auto-close mobile drawer when switching to desktop
      if (!isDrawerScreen) {
        this.mobileDrawerOpen.set(false);
      }
    });
  }

  private setupRouteListener(): void {
    // Automatically close the mobile drawer when navigating to a new route
    this.router.events.pipe(
      filter(event => event instanceof NavigationEnd),
      takeUntilDestroyed()
    ).subscribe(() => {
      if (this.isMobile() && this.mobileDrawerOpen()) {
        this.closeMobileDrawer();
      }
    });
  }
}


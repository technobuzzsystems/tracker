import { Component, ChangeDetectionStrategy, inject, computed, signal, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';
import { MatBadgeModule } from '@angular/material/badge';
import { MatRippleModule } from '@angular/material/core';

import { LayoutService } from '../../core/services/layout.service';
import { AuthService } from '../../core/services/auth.service';
import { NavigationItem } from '../../core/models/navigation.model';
import { APP_NAVIGATION } from '../../core/constants/navigation.constants';
import { hasAnyRole, normalizeRole } from '../../core/enums/roles.enum';

@Component({
  selector: 'app-sidebar',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CommonModule,
    RouterModule,
    MatIconModule,
    MatTooltipModule,
    MatBadgeModule,
    MatRippleModule
  ],
  templateUrl: './sidebar.component.html',
  styleUrls: ['./sidebar.component.scss']
})
export class SidebarComponent {
  public layoutService = inject(LayoutService);
  private authService = inject(AuthService);

  private readonly rawNavItems = signal<NavigationItem[]>(APP_NAVIGATION);

  private readonly currentUserRole = computed<string>(() => {
    const user = this.authService.getCurrentUser()();
    if (!user) return '';
    return normalizeRole(user.role);
  });

  /**
   * Helper to deeply filter navigation items based on role.
   */
  private filterItems(items: NavigationItem[], role: string): NavigationItem[] {
    const filtered: NavigationItem[] = [];

    for (const item of items) {
      let isVisible = true;
      if (item.allowedRoles && item.allowedRoles.length > 0 && role) {
        isVisible = hasAnyRole(role, item.allowedRoles);
      }

      // If it has children, filter them recursively
      let filteredChildren: NavigationItem[] = [];
      if (item.children && item.children.length > 0) {
        filteredChildren = this.filterItems(item.children, role);
        // If all children are filtered out and this is purely a parent, hide it
        if (filteredChildren.length === 0 && !item.route) {
          isVisible = false;
        }
      }

      if (isVisible) {
        filtered.push({
          ...item,
          children: filteredChildren.length > 0 ? filteredChildren : undefined
        });
      }
    }

    return filtered;
  }

  /**
   * Computed filtered navigation.
   * Items are included if:
   *  - allowedRoles is empty/undefined  → visible to all authenticated users
   *  - allowedRoles contains at least one of the user's roles
   */
  readonly visibleNavItems = computed<NavigationItem[]>(() => {
    const user: any = this.authService.getCurrentUser()();
    const role = this.currentUserRole();
    let items = this.filterItems(this.rawNavItems(), role);

    const companyName = (user?.company_name || user?.companyName || '').toLowerCase();
    if (companyName.includes('siddhivinayak')) {
      const allowedLabels = ['live tracking', 'organization', 'employees', 'attendance & leave'];
      const hiddenAttendanceChildren = ['shift management', 'overtime', 'comp-off', 'monthly summary', 'company policies'];
      items = items
        .filter(item => allowedLabels.includes((item.label || '').toLowerCase()))
        .map(item => {
          if ((item.label || '').toLowerCase() === 'attendance & leave' && item.children) {
            return {
              ...item,
              children: item.children.filter(c => !hiddenAttendanceChildren.includes((c.label || '').toLowerCase()))
            };
          }
          return item;
        });
    }

    return items;
  });

  toggleSubmenu(item: NavigationItem): void {
    if (this.layoutService.sidebarCollapsed() && this.layoutService.isDesktopOrTablet()) {
      // Don't toggle submenus if sidebar is collapsed on desktop,
      // optionally expand sidebar instead.
      this.layoutService.toggleSidebar();
    }
    
    // We update the local item state. 
    // Since we use signals, mutating the item directly won't trigger computed, 
    // but the template binds directly to it. To be safe, we could update the signal.
    // However, it's easier to just modify the object since ngFor trackBy will keep reference.
    // Let's do it by updating the signal so OnPush works correctly.
    
    this.rawNavItems.update(items => {
      const updateExpanded = (list: NavigationItem[]): NavigationItem[] => {
        return list.map(nav => {
          if (nav.id === item.id) {
            return { ...nav, isExpanded: !nav.isExpanded };
          }
          if (nav.children) {
            return { ...nav, children: updateExpanded(nav.children) };
          }
          return nav;
        });
      };
      return updateExpanded(items);
    });
  }

  /** Used by ngFor trackBy to prevent full re-renders on badge updates */
  trackByNavId(_index: number, item: NavigationItem): string {
    return item.id;
  }

  logout(): void {
    this.layoutService.closeMobileDrawer();
    this.authService.logout();
  }
}

import { Component, ChangeDetectionStrategy, inject, OnInit, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { LayoutService } from '../../core/services/layout.service';
import { RealTimeService } from '../../core/services/real-time';
import { HeaderComponent } from '../header/header.component';
import { SidebarComponent } from '../sidebar/sidebar.component';
import { FooterComponent } from '../footer/footer.component';

@Component({
  selector: 'app-main-layout',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, RouterModule, HeaderComponent, SidebarComponent, FooterComponent],
  templateUrl: './main-layout.component.html',
  styleUrls: ['./main-layout.component.scss']
})
export class MainLayoutComponent implements OnInit, OnDestroy {
  public layoutService = inject(LayoutService);
  private realTime = inject(RealTimeService);

  ngOnInit(): void {
    this.realTime.connect();
  }

  ngOnDestroy(): void {
    this.realTime.disconnect();
  }

  // Close the drawer if the user clicks the backdrop on mobile
  onBackdropClick(): void {
    this.layoutService.closeMobileDrawer();
  }
}

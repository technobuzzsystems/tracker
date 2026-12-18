import re

html_path = r'd:\Payroll-front\Payroll-System\src\app\features\performance\performance-dashboard\performance-dashboard.component.html'
css_path = r'd:\Payroll-front\Payroll-System\src\app\features\performance\performance-dashboard\performance-dashboard.component.css'

with open(html_path, 'r', encoding='utf-8') as f:
    html = f.read()

employee_dashboard_pattern = re.compile(r'<!-- Employee Dashboard -->\s*<ng-container \*ngIf="userRole === \'EMPLOYEE\'">.*?</ng-container>', re.DOTALL)

new_html = """<!-- Employee Dashboard -->
  <ng-container *ngIf="userRole === 'EMPLOYEE'">
    <div class="premium-ess-perf-container">
      
      <!-- Performance Overview Banner -->
      <div class="perf-overview-premium-card">
         <div class="perf-overview-top">
            <div class="overview-title-sec">
               <div class="star-icon-box"><i class="fas fa-star"></i></div>
               <div class="overview-title-text">
                  <h2>Performance Overview</h2>
                  <p>Track your goals, progress, and achievements</p>
               </div>
            </div>
            <div class="overview-cycle-sec">
               <div class="cycle-pill">
                  <span class="cycle-name">Monthly Appraisal August 2026</span>
                  <span class="cycle-due">Due: Jul 31, 2026</span>
               </div>
            </div>
         </div>
         <div class="perf-overview-bottom">
            <div class="self-review-info">
               <div class="trend-icon"><i class="fas fa-arrow-trend-up"></i></div>
               <div class="sr-text">
                   <h4>Self Review Pending</h4>
                   <p>Please complete your self review for this cycle.</p>
               </div>
            </div>
            <div class="self-review-action">
               <button class="btn btn-white-pill" (click)="toggleSelfReview()">Submit Self Review &rarr;</button>
            </div>
         </div>
      </div>

      <!-- Self Review Form Overlay (Kept logic but hidden by default) -->
      <div class="self-review-section mt-4" *ngIf="showSelfReviewForm">
        <div class="modern-card p-4 bg-white rounded shadow-sm">
          <div class="d-flex align-items-center mb-3">
             <i class="fas fa-file-signature text-primary fs-4 me-2"></i>
             <h3 class="m-0">Self-Appraisal Form</h3>
          </div>
          <form (ngSubmit)="submitSelfReview()" class="review-form">
            <div class="row">
               <div class="col-md-6 mb-3">
                  <label class="fw-bold"><i class="fas fa-trophy text-warning"></i> Key Achievements</label>
                  <textarea class="form-control" rows="3" name="achievements" [(ngModel)]="selfReviewData.achievements" required></textarea>
               </div>
               <div class="col-md-6 mb-3">
                  <label class="fw-bold"><i class="fas fa-exclamation-triangle text-danger"></i> Challenges</label>
                  <textarea class="form-control" rows="3" name="challenges" [(ngModel)]="selfReviewData.challenges" required></textarea>
               </div>
               <div class="col-md-12 mb-3">
                  <label class="fw-bold"><i class="fas fa-bullseye text-success"></i> Future Goals</label>
                  <textarea class="form-control" rows="2" name="futureGoals" [(ngModel)]="selfReviewData.futureGoals"></textarea>
               </div>
            </div>
            <div class="d-flex justify-content-end gap-2">
               <button type="button" class="btn btn-light" (click)="toggleSelfReview()">Cancel</button>
               <button type="submit" class="btn btn-primary">Submit Review</button>
            </div>
          </form>
        </div>
      </div>

      <!-- KPIs Section -->
      <div class="kpis-section">
         <div class="section-heading-premium">
            <div class="heading-left">
               <h3>Your KPIs</h3>
               <p>Track your key performance indicators and progress.</p>
            </div>
            <div class="heading-right">
               <button class="btn btn-purple-soft"><i class="fas fa-chart-line"></i> 2 Active KPIs</button>
            </div>
         </div>
         
         <div class="kpi-cards-grid">
            <!-- Card 1 -->
            <div class="kpi-premium-card">
               <div class="kpi-card-top">
                  <div class="kpi-icon blue"><i class="fas fa-calendar-check"></i></div>
                  <div class="kpi-info">
                     <h4>Attendance</h4>
                     <p>Ensures regularity and punctuality</p>
                  </div>
                  <div class="kpi-badge yellow">70.00%</div>
               </div>
               <div class="kpi-card-bottom">
                  <div class="kpi-progress-bar">
                     <div class="progress-fill" style="width: 70%"></div>
                  </div>
                  <div class="kpi-progress-labels">
                     <span>Progress</span>
                     <span>Weight: 70.00%</span>
                  </div>
               </div>
            </div>
            
            <!-- Card 2 -->
            <div class="kpi-premium-card">
               <div class="kpi-card-top">
                  <div class="kpi-icon purple"><i class="fas fa-bullseye"></i></div>
                  <div class="kpi-info">
                     <h4>Performance</h4>
                     <p>Task completed on time with quality</p>
                  </div>
                  <div class="kpi-badge yellow">60.00%</div>
               </div>
               <div class="kpi-card-bottom">
                  <div class="kpi-progress-bar">
                     <div class="progress-fill" style="width: 60%"></div>
                  </div>
                  <div class="kpi-progress-labels">
                     <span>Progress</span>
                     <span>Weight: 60.00%</span>
                  </div>
               </div>
            </div>
         </div>
      </div>

      <!-- Bottom Grid (Cycle & Summary) -->
      <div class="bottom-grid-premium">
         <!-- Performance Cycle -->
         <div class="panel-premium-card">
            <h3 class="panel-title">Performance Cycle</h3>
            <div class="stepper-horizontal">
               <div class="step completed">
                  <div class="step-icon"><i class="fas fa-check"></i></div>
                  <div class="step-line"></div>
                  <div class="step-content">
                     <h4>Goal Setting</h4>
                     <span class="date">May 01, 2026</span>
                     <span class="status-badge green">Completed</span>
                  </div>
               </div>
               <div class="step completed">
                  <div class="step-icon"><i class="fas fa-check"></i></div>
                  <div class="step-line"></div>
                  <div class="step-content">
                     <h4>Mid Review</h4>
                     <span class="date">Jun 15, 2026</span>
                     <span class="status-badge green">Completed</span>
                  </div>
               </div>
               <div class="step active">
                  <div class="step-icon"><div class="dot"></div></div>
                  <div class="step-line pending"></div>
                  <div class="step-content">
                     <h4>Self Review</h4>
                     <span class="status-text blue">In Progress</span>
                     <span class="status-badge purple-light">Due: Jul 31, 2026</span>
                  </div>
               </div>
               <div class="step pending">
                  <div class="step-icon"></div>
                  <div class="step-content">
                     <h4>Final Review</h4>
                     <span class="status-text gray">Pending</span>
                     <span class="date">Aug 15, 2026</span>
                  </div>
               </div>
            </div>
         </div>
         
         <!-- Summary -->
         <div class="panel-premium-card summary-card">
            <h3 class="panel-title">Summary</h3>
            <div class="summary-list">
               <div class="summary-item">
                  <div class="sum-left"><i class="fas fa-clipboard-list text-indigo opacity-75"></i> Goals Assigned</div>
                  <div class="sum-right">4</div>
               </div>
               <div class="summary-item">
                  <div class="sum-left"><i class="fas fa-check-square text-primary opacity-75"></i> Goals Completed</div>
                  <div class="sum-right">2</div>
               </div>
               <div class="summary-item">
                  <div class="sum-left"><i class="fas fa-chart-line text-success opacity-75"></i> Overall Progress</div>
                  <div class="sum-right text-success fw-bold">65%</div>
               </div>
               <div class="summary-item">
                  <div class="sum-left"><i class="fas fa-calendar-alt text-secondary opacity-75"></i> Last Updated</div>
                  <div class="sum-right">Jun 20, 2026</div>
               </div>
            </div>
         </div>
      </div>

      <!-- Recent Feedback -->
      <div class="feedback-section">
         <div class="section-heading-premium">
            <div class="heading-left">
               <h3>Recent Feedback</h3>
               <p>Feedback and notes from your manager.</p>
            </div>
         </div>
         <div class="feedback-card">
            <div class="fb-header">
               <div class="feedback-card-left">
                  <div class="fb-avatar">RM</div>
                  <div class="fb-info">
                     <h4>Rahul Mehta</h4>
                     <span>Team Lead</span>
                  </div>
                  <div class="fb-badge">Mid Review</div>
               </div>
               <div class="feedback-card-right">
                  <span class="fb-date">Jun 15, 2026</span>
               </div>
            </div>
            <div class="feedback-content">
               Good progress on the assigned tasks. Your code quality and problem solving skills are excellent. Focus more on documentation and team collaboration.
            </div>
         </div>
      </div>

    </div>
  </ng-container>"""

html = employee_dashboard_pattern.sub(new_html, html)

with open(html_path, 'w', encoding='utf-8') as f:
    f.write(html)


css_to_add = """

/* ========================================= */
/* PREMIUM ESS PERFORMANCE STYLES */
/* ========================================= */
.premium-ess-perf-container {
    padding: 24px;
    max-width: 1400px;
    margin: 0 auto;
    font-family: 'Inter', sans-serif;
    color: #1f2937;
}

/* 1. Performance Overview Banner */
.perf-overview-premium-card {
    background: linear-gradient(135deg, #5b54e5 0%, #4f46e5 100%);
    border-radius: 16px;
    padding: 30px;
    color: #fff;
    box-shadow: 0 10px 30px -10px rgba(79, 70, 229, 0.4);
    margin-bottom: 40px;
    position: relative;
    overflow: hidden;
}

.perf-overview-premium-card::before {
    content: '';
    position: absolute;
    top: 0; right: 0; bottom: 0; left: 0;
    background: url('data:image/svg+xml;utf8,<svg opacity="0.05" viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg"><path d="M0,50 C20,30 40,70 60,50 C80,30 100,50 100,50 L100,100 L0,100 Z" fill="white"/></svg>') no-repeat bottom right / cover;
    pointer-events: none;
}

.perf-overview-top {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    margin-bottom: 24px;
    position: relative;
    z-index: 2;
}

.overview-title-sec {
    display: flex;
    align-items: center;
    gap: 16px;
}

.star-icon-box {
    width: 48px;
    height: 48px;
    background: rgba(255, 255, 255, 0.2);
    border-radius: 12px;
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 20px;
    color: #fff;
}

.overview-title-text h2 {
    margin: 0;
    font-size: 24px;
    font-weight: 700;
    letter-spacing: -0.5px;
}

.overview-title-text p {
    margin: 4px 0 0;
    font-size: 14px;
    opacity: 0.85;
}

.overview-cycle-sec {
    text-align: right;
}

.cycle-pill {
    background: rgba(255, 255, 255, 0.15);
    padding: 12px 20px;
    border-radius: 12px;
    display: flex;
    flex-direction: column;
    gap: 4px;
    backdrop-filter: blur(10px);
}

.cycle-pill .cycle-name {
    font-size: 14px;
    font-weight: 600;
}

.cycle-pill .cycle-due {
    font-size: 13px;
    opacity: 0.85;
}

.perf-overview-bottom {
    background: rgba(255, 255, 255, 0.1);
    border-radius: 12px;
    padding: 20px 24px;
    display: flex;
    justify-content: space-between;
    align-items: center;
    backdrop-filter: blur(10px);
    border: 1px solid rgba(255, 255, 255, 0.1);
    position: relative;
    z-index: 2;
}

.self-review-info {
    display: flex;
    align-items: center;
    gap: 16px;
}

.trend-icon {
    font-size: 20px;
    color: #fff;
}

.sr-text h4 {
    margin: 0;
    font-size: 16px;
    font-weight: 600;
}

.sr-text p {
    margin: 2px 0 0;
    font-size: 13px;
    opacity: 0.85;
}

.btn-white-pill {
    background: #fff;
    color: #4f46e5;
    border: none;
    padding: 10px 20px;
    border-radius: 30px;
    font-size: 14px;
    font-weight: 600;
    cursor: pointer;
    transition: all 0.2s ease;
}

.btn-white-pill:hover {
    transform: translateY(-2px);
    box-shadow: 0 4px 12px rgba(0,0,0,0.1);
}

/* 2. Section Headings */
.section-heading-premium {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: 24px;
}

.heading-left h3 {
    margin: 0;
    font-size: 20px;
    font-weight: 700;
    color: #111827;
}

.heading-left p {
    margin: 4px 0 0;
    font-size: 14px;
    color: #6b7280;
}

.btn-purple-soft {
    background: #eff0fe;
    color: #4f46e5;
    border: none;
    padding: 8px 16px;
    border-radius: 8px;
    font-size: 13px;
    font-weight: 600;
}

/* 3. KPIs Grid */
.kpis-section {
    margin-bottom: 40px;
}

.kpi-cards-grid {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 24px;
}

.kpi-premium-card {
    background: #fff;
    border: 1px solid #e5e7eb;
    border-radius: 16px;
    padding: 24px;
    box-shadow: 0 2px 10px rgba(0,0,0,0.02);
    transition: all 0.2s ease;
}

.kpi-premium-card:hover {
    box-shadow: 0 10px 25px -5px rgba(0,0,0,0.05);
    border-color: #d1d5db;
}

.kpi-card-top {
    display: flex;
    align-items: flex-start;
    gap: 16px;
    margin-bottom: 24px;
}

.kpi-icon {
    width: 48px;
    height: 48px;
    border-radius: 12px;
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 20px;
}

.kpi-icon.blue { background: #e0f2fe; color: #0284c7; }
.kpi-icon.purple { background: #f3e8ff; color: #7e22ce; }

.kpi-info {
    flex: 1;
}

.kpi-info h4 {
    margin: 0;
    font-size: 16px;
    font-weight: 700;
    color: #111827;
}

.kpi-info p {
    margin: 4px 0 0;
    font-size: 13px;
    color: #6b7280;
}

.kpi-badge {
    padding: 6px 12px;
    border-radius: 6px;
    font-size: 13px;
    font-weight: 600;
}

.kpi-badge.yellow {
    background: #fef3c7;
    color: #d97706;
}

.kpi-progress-bar {
    background: #f3f4f6;
    height: 8px;
    border-radius: 4px;
    margin-bottom: 12px;
    overflow: hidden;
}

.progress-fill {
    height: 100%;
    background: #4f46e5;
    border-radius: 4px;
}

.kpi-progress-labels {
    display: flex;
    justify-content: space-between;
    font-size: 13px;
    color: #6b7280;
    font-weight: 500;
}


/* 4. Bottom Grid */
.bottom-grid-premium {
    display: grid;
    grid-template-columns: 2fr 1fr;
    gap: 24px;
    margin-bottom: 40px;
}

.panel-premium-card {
    background: #fff;
    border: 1px solid #e5e7eb;
    border-radius: 16px;
    padding: 24px;
    box-shadow: 0 2px 10px rgba(0,0,0,0.02);
}

.panel-title {
    font-size: 18px;
    font-weight: 700;
    color: #111827;
    margin: 0 0 32px 0;
}


/* Stepper */
.stepper-horizontal {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    position: relative;
    padding-top: 10px;
}

.step {
    flex: 1;
    text-align: center;
    position: relative;
    display: flex;
    flex-direction: column;
    align-items: center;
}

.step-icon {
    width: 28px;
    height: 28px;
    border-radius: 50%;
    background: #e5e7eb;
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 12px;
    color: #fff;
    z-index: 2;
}

.step.completed .step-icon {
    background: #4f46e5;
}

.step.active .step-icon {
    background: #4f46e5;
    border: 4px solid #eff0fe;
    width: 32px;
    height: 32px;
}

.step.active .step-icon .dot {
    width: 10px;
    height: 10px;
    background: #fff;
    border-radius: 50%;
}

.step-line {
    position: absolute;
    top: 14px;
    left: 50%;
    width: 100%;
    height: 2px;
    background: #4f46e5;
    z-index: 1;
}

.step-line.pending {
    background: #e5e7eb;
}

.step:last-child .step-line {
    display: none;
}

.step-content {
    margin-top: 16px;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 6px;
}

.step-content h4 {
    margin: 0;
    font-size: 14px;
    font-weight: 600;
    color: #111827;
}

.step-content .date {
    font-size: 12px;
    color: #6b7280;
}

.status-badge {
    font-size: 11px;
    padding: 4px 8px;
    border-radius: 12px;
    font-weight: 600;
}

.status-badge.green { background: #dcfce7; color: #166534; }
.status-badge.purple-light { background: #eff0fe; color: #4f46e5; }
.status-text { font-size: 12px; font-weight: 500; }
.status-text.blue { color: #3b82f6; }
.status-text.gray { color: #9ca3af; }


/* Summary List */
.summary-list {
    display: flex;
    flex-direction: column;
    gap: 16px;
}

.summary-item {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 14px 16px;
    background: #f9fafb;
    border-radius: 12px;
    font-size: 14px;
}

.sum-left {
    display: flex;
    align-items: center;
    gap: 12px;
    color: #4b5563;
    font-weight: 500;
}

.sum-right {
    font-weight: 600;
    color: #111827;
}

.text-indigo { color: #4f46e5; }
.text-primary { color: #3b82f6; }
.text-success { color: #10b981; }
.text-secondary { color: #6b7280; }
.opacity-75 { opacity: 0.75; }


/* 5. Recent Feedback */
.feedback-card {
    background: #fff;
    border: 1px solid #e5e7eb;
    border-left: 4px solid #4f46e5;
    border-radius: 12px;
    padding: 24px;
    box-shadow: 0 2px 8px rgba(0,0,0,0.02);
}

.fb-header {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    margin-bottom: 16px;
}

.feedback-card-left {
    display: flex;
    align-items: center;
    gap: 16px;
}

.fb-avatar {
    width: 42px;
    height: 42px;
    background: #eff0fe;
    color: #4f46e5;
    border-radius: 50%;
    display: flex;
    align-items: center;
    justify-content: center;
    font-weight: 700;
    font-size: 14px;
}

.fb-info h4 {
    margin: 0;
    font-size: 15px;
    font-weight: 700;
    color: #111827;
}

.fb-info span {
    font-size: 13px;
    color: #6b7280;
}

.fb-badge {
    background: #eff6ff;
    color: #2563eb;
    padding: 4px 10px;
    border-radius: 6px;
    font-size: 12px;
    font-weight: 600;
    margin-left: 8px;
}

.fb-date {
    font-size: 13px;
    color: #6b7280;
    font-weight: 500;
}

.feedback-content {
    font-size: 14px;
    color: #4b5563;
    line-height: 1.6;
}

"""

with open(css_path, 'a', encoding='utf-8') as f:
    f.write(css_to_add)

print("Update complete")

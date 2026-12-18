# -*- coding: utf-8 -*-
import os

html_path = r'd:\Payroll-front\Payroll-System\src\app\features\auth\pages\login\login.component.html'
scss_path = r'd:\Payroll-front\Payroll-System\src\app\features\auth\pages\login\login.component.scss'

html_content = """<div class="login-wrapper">
  
  <!-- Left Side: Branding & Info -->
  <div class="login-left">
    <div class="bg-abstract bg-circle-1"></div>
    <div class="bg-abstract bg-circle-2"></div>
    <div class="bg-abstract bg-dots"></div>

    <div class="left-content">
      <!-- Logo -->
      <div class="brand-header">
        <div class="brand-logo-box">
          <i class="fas fa-building-columns"></i>
        </div>
        <div class="brand-text">
          <h3>Enterprise HRMS</h3>
          <p>Payroll & HR Solutions</p>
        </div>
      </div>

      <!-- Hero Text -->
      <div class="hero-section">
        <h1>Simplify Payroll.<br>Empower <span class="highlight">People.</span></h1>
        <p class="hero-sub">All-in-one HR & Payroll platform to manage your workforce, automate processes and drive growth.</p>
      </div>

      <!-- Feature List -->
      <div class="feature-list">
        <div class="feature-item">
          <div class="f-icon-box purple"><i class="fas fa-file-invoice-dollar"></i></div>
          <div class="f-text">
            <h4>Automated Payroll</h4>
            <p>Accurate, fast and reliable payroll processing</p>
          </div>
        </div>
        <div class="feature-item">
          <div class="f-icon-box green"><i class="fas fa-calendar-check"></i></div>
          <div class="f-text">
            <h4>Smart Attendance</h4>
            <p>Real-time tracking and insights</p>
          </div>
        </div>
        <div class="feature-item">
          <div class="f-icon-box orange"><i class="fas fa-user-friends"></i></div>
          <div class="f-text">
            <h4>Self-Service Portal</h4>
            <p>Empower employees, reduce HR workload</p>
          </div>
        </div>
      </div>

      <!-- CSS Dashboard Illustration -->
      <div class="dashboard-illustration">
        <div class="dash-sidebar">
          <div class="sidebar-icon"><i class="fas fa-table-cells-large"></i></div>
          <div class="sidebar-icon"><i class="far fa-user"></i></div>
          <div class="sidebar-icon"><i class="far fa-calendar"></i></div>
          <div class="sidebar-icon"><i class="fas fa-chart-line"></i></div>
          <div class="sidebar-icon bottom"><i class="fas fa-cog"></i></div>
        </div>
        <div class="dash-main">
          <div class="dash-top-widgets">
            <div class="dash-widget">
              <span class="w-label">Total Employees</span>
              <div class="w-val-row">
                <span class="w-val">248</span>
                <i class="fas fa-user-friends text-purple"></i>
              </div>
            </div>
            <div class="dash-widget">
              <span class="w-label">Present Today</span>
              <div class="w-val-row">
                <span class="w-val">230</span>
                <span class="w-stat"><i class="fas fa-arrow-trend-up"></i> 92.7%</span>
              </div>
            </div>
          </div>
          <div class="dash-bottom-widgets">
            <div class="dash-chart">
              <span class="w-label">Payroll Overview</span>
              <div class="css-bar-chart">
                 <div class="bar" style="height: 20%"></div>
                 <div class="bar" style="height: 40%"></div>
                 <div class="bar" style="height: 30%"></div>
                 <div class="bar" style="height: 60%"></div>
                 <div class="bar" style="height: 50%"></div>
                 <div class="bar" style="height: 40%"></div>
                 <div class="bar" style="height: 80%"></div>
                 <div class="bar" style="height: 60%"></div>
              </div>
            </div>
            <div class="dash-donut-container">
               <div class="css-donut">
                  <div class="css-donut-hole"></div>
               </div>
            </div>
          </div>
        </div>
        <!-- Potted plant mock -->
        <div class="plant-illustration">
           <div class="leaf leaf-1"></div>
           <div class="leaf leaf-2"></div>
           <div class="leaf leaf-3"></div>
           <div class="leaf leaf-4"></div>
           <div class="pot"></div>
        </div>
      </div>

    </div>
  </div>

  <!-- Right Side: Form -->
  <div class="login-right">
    <div class="form-container">
      
      <!-- Top Graphic -->
      <div class="login-top-graphic">
        <div class="dotted-ring ring-1"></div>
        <div class="dotted-ring ring-2"></div>
        <div class="center-icon-box">
          <i class="fas fa-building-columns"></i>
        </div>
        <div class="floating-dot dot-green"></div>
        <div class="floating-dot dot-purple"></div>
      </div>

      <!-- Welcome Text -->
      <div class="welcome-text">
        <h2>Welcome Back! <span>??</span></h2>
        <p>Sign in to your account to continue</p>
      </div>

      <!-- Global Error -->
      <div class="error-banner" *ngIf="errorMessage()">
        <i class="fas fa-exclamation-circle"></i> {{ errorMessage() }}
      </div>

      <!-- Form -->
      <form [formGroup]="loginForm" (ngSubmit)="onSubmit()" class="custom-login-form" novalidate>
        
        <div class="input-group">
          <div class="input-wrapper" [class.has-error]="loginForm.controls.email.invalid && loginForm.controls.email.touched">
            <i class="far fa-envelope left-icon"></i>
            <input type="email" formControlName="email" placeholder="Email Address*" required autocomplete="email">
          </div>
        </div>

        <div class="input-group mt-3">
          <div class="input-wrapper" [class.has-error]="loginForm.controls.password.invalid && loginForm.controls.password.touched">
            <i class="fas fa-lock left-icon"></i>
            <input [type]="hidePassword() ? 'password' : 'text'" formControlName="password" placeholder="Password*" required autocomplete="current-password">
            <button type="button" class="right-icon-btn" (click)="togglePasswordVisibility()">
              <i class="far" [ngClass]="hidePassword() ? 'fa-eye-slash' : 'fa-eye'"></i>
            </button>
          </div>
        </div>

        <div class="form-options">
          <label class="custom-checkbox">
            <input type="checkbox" formControlName="rememberMe">
            <span class="checkmark"></span>
            <span class="cb-text">Remember me</span>
          </label>
          <a routerLink="/auth/forgot-password" class="forgot-link">Forgot password?</a>
        </div>

        <button type="submit" class="btn-primary-login" [disabled]="isLoading()">
          <span *ngIf="!isLoading()">Sign In <i class="fas fa-arrow-right"></i></span>
          <mat-spinner *ngIf="isLoading()" diameter="20" class="spinner-white" style="margin: 0 auto;"></mat-spinner>
        </button>

      </form>

      <div class="divider">
        <span>or</span>
      </div>

      <button type="button" class="btn-google-login">
        <img src="https://www.svgrepo.com/show/475656/google-color.svg" alt="Google">
        Sign in with Google
      </button>

      <div class="footer-copyright">
        &copy; {{ currentYear }} TechnoBuzz Systems. All rights reserved.
      </div>

    </div>
  </div>
</div>
"""

scss_content = """
@import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&display=swap');

* {
  box-sizing: border-box;
}

:host {
  display: block;
  font-family: 'Inter', sans-serif;
  height: 100vh;
  width: 100vw;
  overflow: hidden;
}

.login-wrapper {
  display: flex;
  height: 100vh;
  width: 100vw;
}

/* ========================================================================= */
/* LEFT SIDE: BRANDING & INFO */
/* ========================================================================= */
.login-left {
  flex: 1;
  background: linear-gradient(145deg, #f3f0ff 0%, #ede8fe 100%);
  position: relative;
  overflow: hidden;
  display: flex;
  flex-direction: column;
  justify-content: center;
  align-items: center;
  padding: 40px;
}

/* Background Abstracts */
.bg-abstract {
  position: absolute;
  border: 1px solid rgba(99, 102, 241, 0.1);
  border-radius: 50%;
  pointer-events: none;
}
.bg-circle-1 {
  width: 600px;
  height: 600px;
  top: -200px;
  right: -100px;
  border-width: 2px;
}
.bg-circle-2 {
  width: 800px;
  height: 800px;
  top: -300px;
  right: -200px;
  border-width: 1px;
}
.bg-dots {
  width: 60px;
  height: 60px;
  top: 30%;
  right: 15%;
  background-image: radial-gradient(rgba(99, 102, 241, 0.2) 2px, transparent 2px);
  background-size: 15px 15px;
  border: none;
  border-radius: 0;
}

.left-content {
  width: 100%;
  max-width: 500px;
  position: relative;
  z-index: 10;
}

/* Logo */
.brand-header {
  display: flex;
  align-items: center;
  gap: 16px;
  margin-bottom: 50px;
}
.brand-logo-box {
  width: 56px;
  height: 56px;
  background: #ffffff;
  border-radius: 12px;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 24px;
  color: #4f46e5;
  box-shadow: 0 10px 25px rgba(79, 70, 229, 0.1);
}
.brand-text h3 {
  margin: 0;
  font-size: 22px;
  font-weight: 700;
  color: #1e1b4b;
}
.brand-text p {
  margin: 2px 0 0;
  font-size: 14px;
  color: #6b7280;
  font-weight: 500;
}

/* Hero Section */
.hero-section {
  margin-bottom: 40px;
}
.hero-section h1 {
  font-size: 42px;
  font-weight: 800;
  color: #111827;
  line-height: 1.2;
  margin: 0 0 16px 0;
}
.highlight {
  color: #6366f1;
}
.hero-sub {
  font-size: 16px;
  color: #4b5563;
  line-height: 1.6;
  margin: 0;
}

/* Features */
.feature-list {
  display: flex;
  flex-direction: column;
  gap: 20px;
  margin-bottom: 50px;
}
.feature-item {
  display: flex;
  align-items: center;
  gap: 16px;
}
.f-icon-box {
  width: 48px;
  height: 48px;
  border-radius: 12px;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 20px;
}
.f-icon-box.purple { background: #e0e7ff; color: #4f46e5; }
.f-icon-box.green { background: #dcfce7; color: #10b981; }
.f-icon-box.orange { background: #ffedd5; color: #f97316; }

.f-text h4 {
  margin: 0;
  font-size: 15px;
  font-weight: 700;
  color: #1f2937;
}
.f-text p {
  margin: 2px 0 0;
  font-size: 13px;
  color: #6b7280;
}

/* Dashboard Mock Illustration */
.dashboard-illustration {
  position: absolute;
  top: 75%;
  left: 20%;
  width: 450px;
  height: 280px;
  background: #ffffff;
  border-radius: 16px;
  box-shadow: 0 20px 40px rgba(0,0,0,0.08);
  display: flex;
  overflow: hidden;
  z-index: 5;
}
.dash-sidebar {
  width: 50px;
  background: #4f46e5;
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 16px 0;
  gap: 16px;
}
.sidebar-icon {
  color: rgba(255,255,255,0.7);
  font-size: 14px;
}
.sidebar-icon:first-child { color: #ffffff; margin-bottom: 20px; }
.sidebar-icon.bottom { margin-top: auto; }

.dash-main {
  flex: 1;
  padding: 20px;
  display: flex;
  flex-direction: column;
  gap: 16px;
  background: #f8fafc;
}
.dash-top-widgets {
  display: flex;
  gap: 16px;
}
.dash-widget {
  flex: 1;
  background: #ffffff;
  border-radius: 12px;
  padding: 12px;
  border: 1px solid #f1f5f9;
}
.w-label {
  font-size: 10px;
  color: #64748b;
  font-weight: 600;
  text-transform: uppercase;
  display: block;
  margin-bottom: 8px;
}
.w-val-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
}
.w-val {
  font-size: 20px;
  font-weight: 800;
  color: #0f172a;
}
.w-stat {
  font-size: 11px;
  color: #10b981;
  font-weight: 600;
}
.text-purple { color: #8b5cf6; font-size: 14px; }

.dash-bottom-widgets {
  display: flex;
  gap: 16px;
  height: 130px;
}
.dash-chart {
  flex: 2;
  background: #ffffff;
  border-radius: 12px;
  padding: 12px;
  border: 1px solid #f1f5f9;
  display: flex;
  flex-direction: column;
}
.css-bar-chart {
  flex: 1;
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 8px;
  margin-top: 10px;
  padding: 0 4px;
}
.css-bar-chart .bar {
  flex: 1;
  background: #a5b4fc;
  border-radius: 4px 4px 0 0;
}
.css-bar-chart .bar:nth-child(2), .css-bar-chart .bar:nth-child(5) {
  background: #6366f1;
}

.dash-donut-container {
  flex: 1;
  background: #ffffff;
  border-radius: 12px;
  border: 1px solid #f1f5f9;
  display: flex;
  align-items: center;
  justify-content: center;
}
.css-donut {
  width: 60px;
  height: 60px;
  border-radius: 50%;
  background: conic-gradient(#6366f1 0% 70%, #e2e8f0 70% 100%);
  display: flex;
  align-items: center;
  justify-content: center;
}
.css-donut-hole {
  width: 36px;
  height: 36px;
  background: #ffffff;
  border-radius: 50%;
}

/* Plant Mock */
.plant-illustration {
  position: absolute;
  bottom: -20px;
  left: -80px;
  width: 100px;
  height: 150px;
  z-index: 10;
}
.pot {
  position: absolute;
  bottom: 20px;
  left: 25px;
  width: 50px;
  height: 40px;
  background: #ffffff;
  border-radius: 4px 4px 20px 20px;
  box-shadow: 0 10px 15px rgba(0,0,0,0.1);
  z-index: 3;
}
.leaf {
  position: absolute;
  background: #34d399;
  border-radius: 0 20px 0 20px;
  z-index: 1;
}
.leaf-1 { width: 30px; height: 50px; bottom: 50px; left: 10px; transform: rotate(-30deg); background: #10b981; }
.leaf-2 { width: 40px; height: 60px; bottom: 55px; left: 45px; transform: rotate(40deg); background: #059669; }
.leaf-3 { width: 25px; height: 45px; bottom: 80px; left: 20px; transform: rotate(-10deg); }
.leaf-4 { width: 20px; height: 40px; bottom: 70px; left: 60px; transform: rotate(60deg); background: #6ee7b7; }


/* ========================================================================= */
/* RIGHT SIDE: LOGIN FORM */
/* ========================================================================= */
.login-right {
  flex: 1;
  background: #ffffff;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 40px;
}

.form-container {
  width: 100%;
  max-width: 420px;
  display: flex;
  flex-direction: column;
  align-items: center;
}

/* Top Graphic */
.login-top-graphic {
  position: relative;
  width: 120px;
  height: 120px;
  display: flex;
  align-items: center;
  justify-content: center;
  margin-bottom: 24px;
}
.dotted-ring {
  position: absolute;
  border: 1px dashed rgba(99, 102, 241, 0.3);
  border-radius: 50%;
}
.ring-1 { width: 100px; height: 100px; }
.ring-2 { width: 120px; height: 120px; border-style: dotted; border-color: rgba(99, 102, 241, 0.15); }
.center-icon-box {
  width: 64px;
  height: 64px;
  background: #f3f0ff;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 28px;
  color: #4f46e5;
  z-index: 2;
}
.floating-dot {
  position: absolute;
  width: 8px;
  height: 8px;
  border-radius: 50%;
}
.dot-green { background: #34d399; top: 10%; left: 10%; }
.dot-purple { background: #a78bfa; bottom: 10%; right: 10%; }

/* Welcome Text */
.welcome-text {
  text-align: center;
  margin-bottom: 32px;
}
.welcome-text h2 {
  font-size: 28px;
  font-weight: 800;
  color: #111827;
  margin: 0 0 8px 0;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
}
.welcome-text p {
  margin: 0;
  font-size: 15px;
  color: #6b7280;
}

/* Form Styles */
.custom-login-form {
  width: 100%;
}

.input-group {
  margin-bottom: 20px;
}

.input-wrapper {
  display: flex;
  align-items: center;
  border: 1px solid #e5e7eb;
  border-radius: 8px;
  padding: 0 16px;
  height: 52px;
  background: #ffffff;
  transition: all 0.2s ease;
}
.input-wrapper:focus-within {
  border-color: #6366f1;
  box-shadow: 0 0 0 3px rgba(99, 102, 241, 0.1);
}
.input-wrapper.has-error {
  border-color: #ef4444;
}

.left-icon {
  color: #9ca3af;
  font-size: 18px;
  margin-right: 12px;
}
.input-wrapper input {
  flex: 1;
  border: none;
  background: transparent;
  outline: none;
  font-size: 15px;
  color: #1f2937;
  height: 100%;
}
.input-wrapper input::placeholder {
  color: #9ca3af;
}

.right-icon-btn {
  background: none;
  border: none;
  color: #9ca3af;
  font-size: 18px;
  cursor: pointer;
  padding: 0;
  display: flex;
  align-items: center;
  justify-content: center;
}

.form-options {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 24px;
}

.custom-checkbox {
  display: flex;
  align-items: center;
  cursor: pointer;
  position: relative;
  font-size: 14px;
  color: #4b5563;
  font-weight: 500;
}
.custom-checkbox input {
  position: absolute;
  opacity: 0;
  cursor: pointer;
  height: 0;
  width: 0;
}
.checkmark {
  height: 18px;
  width: 18px;
  background-color: #fff;
  border: 1px solid #d1d5db;
  border-radius: 4px;
  margin-right: 10px;
  display: flex;
  align-items: center;
  justify-content: center;
}
.custom-checkbox:hover input ~ .checkmark {
  border-color: #6366f1;
}
.custom-checkbox input:checked ~ .checkmark {
  background-color: #6366f1;
  border-color: #6366f1;
}
.checkmark:after {
  content: "";
  display: none;
  width: 4px;
  height: 9px;
  border: solid white;
  border-width: 0 2px 2px 0;
  transform: rotate(45deg);
  margin-bottom: 2px;
}
.custom-checkbox input:checked ~ .checkmark:after {
  display: block;
}

.forgot-link {
  color: #6366f1;
  font-size: 14px;
  font-weight: 600;
  text-decoration: none;
}
.forgot-link:hover {
  text-decoration: underline;
}

.btn-primary-login {
  width: 100%;
  height: 52px;
  background: linear-gradient(to right, #7c3aed, #4f46e5);
  color: #fff;
  border: none;
  border-radius: 8px;
  font-size: 16px;
  font-weight: 600;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: opacity 0.2s;
}
.btn-primary-login:hover {
  opacity: 0.9;
}
.btn-primary-login:disabled {
  opacity: 0.7;
  cursor: not-allowed;
}
.btn-primary-login span {
  display: flex;
  align-items: center;
  gap: 8px;
}

.divider {
  width: 100%;
  text-align: center;
  border-bottom: 1px solid #e5e7eb;
  line-height: 0.1em;
  margin: 32px 0;
}
.divider span {
  background: #fff;
  padding: 0 10px;
  color: #9ca3af;
  font-size: 14px;
  font-weight: 500;
}

.btn-google-login {
  width: 100%;
  height: 52px;
  background: #fff;
  border: 1px solid #e5e7eb;
  border-radius: 8px;
  font-size: 15px;
  font-weight: 600;
  color: #374151;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 12px;
  cursor: pointer;
  transition: background 0.2s;
  margin-bottom: 40px;
}
.btn-google-login:hover {
  background: #f9fafb;
}
.btn-google-login img {
  width: 20px;
  height: 20px;
}

.footer-copyright {
  text-align: center;
  font-size: 13px;
  color: #9ca3af;
}

.error-banner {
  width: 100%;
  background: #fef2f2;
  color: #ef4444;
  padding: 12px 16px;
  border-radius: 8px;
  font-size: 14px;
  font-weight: 500;
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 24px;
}

/* Hide scrollbar for host */
::-webkit-scrollbar {
  display: none;
}

/* Responsive */
@media (max-width: 992px) {
  .login-left {
    display: none;
  }
}
"""

with open(html_path, 'w', encoding='utf-8') as f:
    f.write(html_content)

with open(scss_path, 'w', encoding='utf-8') as f:
    f.write(scss_content)

print("Login updated")

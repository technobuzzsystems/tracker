-- Siddhivinayak Group System Workflow Schema (040)
-- Ensures multi-tenant user columns, roles, roster rules, device & 5-capture face approvals,
-- supervisor handoffs, 6-state GPS tracking, street transfers, cleaning inspections,
-- disputes with self-review prevention, report schedules, revisions, and all 18 reports (R01-R18).

-- 1. Ensure companies has is_active & users has company_id, branch_id, preferred_language
ALTER TABLE companies ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE users ADD COLUMN IF NOT EXISTS company_id UUID REFERENCES companies(id) ON DELETE SET NULL;
ALTER TABLE users ADD COLUMN IF NOT EXISTS branch_id UUID REFERENCES branches(id) ON DELETE SET NULL;
ALTER TABLE users ADD COLUMN IF NOT EXISTS preferred_language VARCHAR(5) NOT NULL DEFAULT 'en';

-- 2. Ensure all workflow roles exist
INSERT INTO roles (name, description) VALUES
  ('Supervisor', 'Field supervisor managing assigned team, face scans, alerts and transfers'),
  ('Independent Reviewer', 'Independent reviewer deciding disputes, corrections and escalated incidents'),
  ('Inspector', 'Field inspector verifying street cleaning quality (Pass / Rework)')
ON CONFLICT (name) DO NOTHING;

-- 3. Zones & Wards
CREATE TABLE IF NOT EXISTS street_zones (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID,
  name VARCHAR(120) NOT NULL,
  code VARCHAR(40),
  description TEXT,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_by UUID,
  created_at TIMESTAMPTZ DEFAULT NOW()
);
ALTER TABLE street_zones ADD COLUMN IF NOT EXISTS description TEXT;
ALTER TABLE street_zones ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT true;

CREATE TABLE IF NOT EXISTS street_wards (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID,
  zone_id UUID REFERENCES street_zones(id) ON DELETE CASCADE,
  name VARCHAR(120) NOT NULL,
  code VARCHAR(40),
  description TEXT,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_by UUID,
  created_at TIMESTAMPTZ DEFAULT NOW()
);
ALTER TABLE street_wards ADD COLUMN IF NOT EXISTS description TEXT;
ALTER TABLE street_wards ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT true;

-- 4. Street Register links on employee_work_areas
ALTER TABLE employee_work_areas ADD COLUMN IF NOT EXISTS zone_id UUID REFERENCES street_zones(id) ON DELETE SET NULL;
ALTER TABLE employee_work_areas ADD COLUMN IF NOT EXISTS ward_id UUID REFERENCES street_wards(id) ON DELETE SET NULL;
ALTER TABLE employee_work_areas ADD COLUMN IF NOT EXISTS segment_code VARCHAR(60);
ALTER TABLE employee_work_areas ADD COLUMN IF NOT EXISTS shift_name VARCHAR(60) DEFAULT 'Morning';

-- 5. Daily Roster (recurring / temporary / permanent)
CREATE TABLE IF NOT EXISTS street_rosters (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID,
  employee_id UUID NOT NULL,
  supervisor_id UUID,
  work_area_id UUID,
  zone_id UUID,
  ward_id UUID,
  roster_type VARCHAR(20) DEFAULT 'recurring',
  start_date DATE NOT NULL,
  end_date DATE,
  shift_start VARCHAR(10) DEFAULT '08:00',
  shift_end VARCHAR(10) DEFAULT '16:30',
  status VARCHAR(20) DEFAULT 'published',
  created_by UUID,
  created_at TIMESTAMPTZ DEFAULT NOW()
);
ALTER TABLE street_rosters ADD COLUMN IF NOT EXISTS shift_name VARCHAR(60) DEFAULT 'Morning';
ALTER TABLE street_rosters ADD COLUMN IF NOT EXISTS weekdays TEXT[] DEFAULT ARRAY['Mon','Tue','Wed','Thu','Fri','Sat','Sun'];
ALTER TABLE street_rosters ADD COLUMN IF NOT EXISTS is_published BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE street_rosters ADD COLUMN IF NOT EXISTS published_at TIMESTAMPTZ;
ALTER TABLE street_rosters ADD COLUMN IF NOT EXISTS published_by UUID;
ALTER TABLE street_rosters ADD COLUMN IF NOT EXISTS is_leave BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE street_rosters ADD COLUMN IF NOT EXISTS is_cancelled BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE street_rosters ADD COLUMN IF NOT EXISTS notes TEXT;
ALTER TABLE street_rosters ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT NOW();

-- 6. Device Approval Workflow (separate from face enrollment)
ALTER TABLE employee_registered_devices ADD COLUMN IF NOT EXISTS approval_status VARCHAR(25) NOT NULL DEFAULT 'pending';
ALTER TABLE employee_registered_devices ADD COLUMN IF NOT EXISTS device_role VARCHAR(25) NOT NULL DEFAULT 'employee';
ALTER TABLE employee_registered_devices ADD COLUMN IF NOT EXISTS approved_by UUID;
ALTER TABLE employee_registered_devices ADD COLUMN IF NOT EXISTS approved_at TIMESTAMPTZ;
ALTER TABLE employee_registered_devices ADD COLUMN IF NOT EXISTS revoked_by UUID;
ALTER TABLE employee_registered_devices ADD COLUMN IF NOT EXISTS revoked_at TIMESTAMPTZ;
ALTER TABLE employee_registered_devices ADD COLUMN IF NOT EXISTS revocation_reason TEXT;
ALTER TABLE employee_registered_devices ADD COLUMN IF NOT EXISTS requested_at TIMESTAMPTZ DEFAULT NOW();

-- Device approval history log for R16 report
CREATE TABLE IF NOT EXISTS device_approval_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID,
  employee_id UUID,
  user_id UUID,
  device_id VARCHAR(180) NOT NULL,
  device_name VARCHAR(255),
  device_role VARCHAR(25) DEFAULT 'employee',
  event_type VARCHAR(30) NOT NULL, -- requested, approved, revoked, replaced
  reason TEXT,
  acted_by UUID,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 7. 5-Capture Face Enrollment Requests (with consent & reviewer approval)
CREATE TABLE IF NOT EXISTS face_enrollment_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID,
  employee_id UUID NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
  consent_accepted BOOLEAN NOT NULL DEFAULT false,
  consent_at TIMESTAMPTZ,
  captures JSONB NOT NULL DEFAULT '[]'::jsonb, -- 5 pose metadata (angle, quality, captured_at) — excluded from routine exports
  descriptor JSONB,
  quality_summary JSONB,
  status VARCHAR(25) NOT NULL DEFAULT 'pending', -- pending, approved, resubmission_requested, rejected
  reviewed_by UUID,
  reviewed_at TIMESTAMPTZ,
  review_reason TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_fer_employee ON face_enrollment_requests(employee_id);
CREATE INDEX IF NOT EXISTS idx_fer_status ON face_enrollment_requests(status);

-- 8. Supervisor Scan 1:Many -> Present / Tracking Pending Handoffs
CREATE TABLE IF NOT EXISTS attendance_handoffs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID,
  employee_id UUID NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
  supervisor_user_id UUID NOT NULL,
  work_date DATE NOT NULL DEFAULT CURRENT_DATE,
  work_area_id UUID REFERENCES employee_work_areas(id) ON DELETE SET NULL,
  attendance_id UUID,
  session_id UUID,
  match_confidence NUMERIC(5,2),
  liveness_verified BOOLEAN NOT NULL DEFAULT true,
  confirmed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  gps_started_at TIMESTAMPTZ,
  unverified_minutes INT NOT NULL DEFAULT 0,
  status VARCHAR(30) NOT NULL DEFAULT 'tracking_pending', -- tracking_pending, tracking_active, disputed, completed
  disputed BOOLEAN NOT NULL DEFAULT false,
  dispute_reason TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_ah_emp_date ON attendance_handoffs(employee_id, work_date);
CREATE INDEX IF NOT EXISTS idx_ah_status ON attendance_handoffs(status);

-- 9. Tracking session enhancements (6 states, 120s/3-fix exit, 2-fix return, 5 minute categories)
ALTER TABLE work_area_tracking_sessions ADD COLUMN IF NOT EXISTS gps_state VARCHAR(30) NOT NULL DEFAULT 'inside';
ALTER TABLE work_area_tracking_sessions ADD COLUMN IF NOT EXISTS consecutive_outside_count INT NOT NULL DEFAULT 0;
ALTER TABLE work_area_tracking_sessions ADD COLUMN IF NOT EXISTS first_outside_at TIMESTAMPTZ;
ALTER TABLE work_area_tracking_sessions ADD COLUMN IF NOT EXISTS last_outside_ping_at TIMESTAMPTZ;
ALTER TABLE work_area_tracking_sessions ADD COLUMN IF NOT EXISTS consecutive_inside_count INT NOT NULL DEFAULT 0;
ALTER TABLE work_area_tracking_sessions ADD COLUMN IF NOT EXISTS last_reliable_gps_at TIMESTAMPTZ;
ALTER TABLE work_area_tracking_sessions ADD COLUMN IF NOT EXISTS last_accuracy_m NUMERIC(10,2);
ALTER TABLE work_area_tracking_sessions ADD COLUMN IF NOT EXISTS checkin_method VARCHAR(30) DEFAULT 'self_face';
ALTER TABLE work_area_tracking_sessions ADD COLUMN IF NOT EXISTS unverified_handoff_minutes INT NOT NULL DEFAULT 0;
ALTER TABLE work_area_tracking_sessions ADD COLUMN IF NOT EXISTS inside_minutes INT NOT NULL DEFAULT 0;
ALTER TABLE work_area_tracking_sessions ADD COLUMN IF NOT EXISTS outside_minutes INT NOT NULL DEFAULT 0;
ALTER TABLE work_area_tracking_sessions ADD COLUMN IF NOT EXISTS break_minutes INT NOT NULL DEFAULT 0;
ALTER TABLE work_area_tracking_sessions ADD COLUMN IF NOT EXISTS transfer_minutes INT NOT NULL DEFAULT 0;
ALTER TABLE work_area_tracking_sessions ADD COLUMN IF NOT EXISTS unknown_minutes INT NOT NULL DEFAULT 0;
ALTER TABLE work_area_tracking_sessions ADD COLUMN IF NOT EXISTS target_minutes INT NOT NULL DEFAULT 480;
ALTER TABLE work_area_tracking_sessions ADD COLUMN IF NOT EXISTS is_early_checkout BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE work_area_tracking_sessions ADD COLUMN IF NOT EXISTS stop_receipt_missing BOOLEAN NOT NULL DEFAULT false;

-- 10. Exit Alert Confirmation, Acknowledge, Escalate & Closure
ALTER TABLE work_area_exits ADD COLUMN IF NOT EXISTS is_confirmed BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE work_area_exits ADD COLUMN IF NOT EXISTS readings_count INT NOT NULL DEFAULT 1;
ALTER TABLE work_area_exits ADD COLUMN IF NOT EXISTS span_seconds INT NOT NULL DEFAULT 0;
ALTER TABLE work_area_exits ADD COLUMN IF NOT EXISTS incident_status VARCHAR(25) NOT NULL DEFAULT 'open'; -- open, acknowledged, escalated, closed
ALTER TABLE work_area_exits ADD COLUMN IF NOT EXISTS acknowledged_by UUID;
ALTER TABLE work_area_exits ADD COLUMN IF NOT EXISTS acknowledged_at TIMESTAMPTZ;
ALTER TABLE work_area_exits ADD COLUMN IF NOT EXISTS ack_note TEXT;
ALTER TABLE work_area_exits ADD COLUMN IF NOT EXISTS escalated_to_reviewer BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE work_area_exits ADD COLUMN IF NOT EXISTS escalated_at TIMESTAMPTZ;
ALTER TABLE work_area_exits ADD COLUMN IF NOT EXISTS escalation_reason TEXT;
ALTER TABLE work_area_exits ADD COLUMN IF NOT EXISTS closed_by UUID;
ALTER TABLE work_area_exits ADD COLUMN IF NOT EXISTS closed_at TIMESTAMPTZ;
ALTER TABLE work_area_exits ADD COLUMN IF NOT EXISTS closure_reason TEXT;

-- 11. Offline-synced GPS logs metadata
ALTER TABLE employee_location_logs ADD COLUMN IF NOT EXISTS is_reliable BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE employee_location_logs ADD COLUMN IF NOT EXISTS is_delayed_sync BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE employee_location_logs ADD COLUMN IF NOT EXISTS synced_at TIMESTAMPTZ DEFAULT NOW();
ALTER TABLE employee_location_logs ADD COLUMN IF NOT EXISTS work_area_id UUID;

-- 12. Temporary Street Transfers
CREATE TABLE IF NOT EXISTS street_transfers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID,
  employee_id UUID NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
  session_id UUID,
  from_work_area_id UUID REFERENCES employee_work_areas(id) ON DELETE SET NULL,
  to_work_area_id UUID REFERENCES employee_work_areas(id) ON DELETE SET NULL,
  authorized_by UUID NOT NULL,
  effective_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  ended_at TIMESTAMPTZ,
  transfer_minutes INT NOT NULL DEFAULT 0,
  reason TEXT,
  status VARCHAR(20) NOT NULL DEFAULT 'active', -- active, completed, cancelled
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 13. Breaks
CREATE TABLE IF NOT EXISTS employee_breaks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id UUID NOT NULL,
  session_id UUID,
  break_type VARCHAR(40) DEFAULT 'authorized',
  started_at TIMESTAMPTZ DEFAULT NOW(),
  ended_at TIMESTAMPTZ,
  duration_minutes INT DEFAULT 0,
  notes TEXT
);
ALTER TABLE employee_breaks ADD COLUMN IF NOT EXISTS notes TEXT;

-- 14. Cleaning Inspections (Pass / Rework / Re-inspection)
CREATE TABLE IF NOT EXISTS cleaning_inspections (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID,
  work_area_id UUID,
  employee_id UUID,
  inspector_id UUID NOT NULL,
  inspection_date DATE DEFAULT CURRENT_DATE,
  outcome VARCHAR(20) NOT NULL,
  notes TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);
ALTER TABLE cleaning_inspections ADD COLUMN IF NOT EXISTS zone_id UUID REFERENCES street_zones(id) ON DELETE SET NULL;
ALTER TABLE cleaning_inspections ADD COLUMN IF NOT EXISTS ward_id UUID REFERENCES street_wards(id) ON DELETE SET NULL;
ALTER TABLE cleaning_inspections ADD COLUMN IF NOT EXISTS segment_code VARCHAR(60);
ALTER TABLE cleaning_inspections ADD COLUMN IF NOT EXISTS rework_required BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE cleaning_inspections ADD COLUMN IF NOT EXISTS rework_notes TEXT;
ALTER TABLE cleaning_inspections ADD COLUMN IF NOT EXISTS reinspection_of UUID;
ALTER TABLE cleaning_inspections ADD COLUMN IF NOT EXISTS closed_at TIMESTAMPTZ;
ALTER TABLE cleaning_inspections ADD COLUMN IF NOT EXISTS status VARCHAR(25) NOT NULL DEFAULT 'open';

-- 15. Disputes & Appeals (strict self-review prevention)
CREATE TABLE IF NOT EXISTS attendance_disputes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID,
  employee_id UUID NOT NULL,
  attendance_date DATE DEFAULT CURRENT_DATE,
  reason TEXT NOT NULL,
  supervisor_note TEXT,
  reviewer_id UUID,
  reviewer_decision VARCHAR(25) DEFAULT 'pending',
  reviewer_reason TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);
ALTER TABLE attendance_disputes ADD COLUMN IF NOT EXISTS event_type VARCHAR(40) DEFAULT 'shift_summary';
ALTER TABLE attendance_disputes ADD COLUMN IF NOT EXISTS reference_id UUID;
ALTER TABLE attendance_disputes ADD COLUMN IF NOT EXISTS original_snapshot JSONB;
ALTER TABLE attendance_disputes ADD COLUMN IF NOT EXISTS supervisor_user_id UUID;
ALTER TABLE attendance_disputes ADD COLUMN IF NOT EXISTS supervisor_noted_at TIMESTAMPTZ;
ALTER TABLE attendance_disputes ADD COLUMN IF NOT EXISTS reviewer_decided_at TIMESTAMPTZ;
ALTER TABLE attendance_disputes ADD COLUMN IF NOT EXISTS appealed BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE attendance_disputes ADD COLUMN IF NOT EXISTS appeal_reason TEXT;
ALTER TABLE attendance_disputes ADD COLUMN IF NOT EXISTS appealed_at TIMESTAMPTZ;
ALTER TABLE attendance_disputes ADD COLUMN IF NOT EXISTS manual_correction_type VARCHAR(40); -- distinguishable from face check-in

-- 16. Report Revisions & Schedule Runs
CREATE TABLE IF NOT EXISTS report_revisions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID,
  report_code VARCHAR(10) NOT NULL,
  work_date DATE NOT NULL DEFAULT CURRENT_DATE,
  revision_number INT NOT NULL DEFAULT 1,
  previous_summary JSONB,
  new_summary JSONB,
  reason TEXT NOT NULL,
  changed_by UUID,
  notified_roles TEXT[] DEFAULT ARRAY['Admin','HR','Supervisor','Independent Reviewer'],
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS report_schedule_runs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID,
  schedule_slot VARCHAR(30) NOT NULL, -- start_plus_15, close_plus_15, next_day_0600, weekly, monthly
  work_date DATE NOT NULL DEFAULT CURRENT_DATE,
  run_at TIMESTAMPTZ DEFAULT NOW(),
  status VARCHAR(20) NOT NULL DEFAULT 'completed',
  triggered_by UUID,
  summary JSONB
);

-- 17. Shift-level verification & check-in method tag on attendance
ALTER TABLE attendance ADD COLUMN IF NOT EXISTS verification_source VARCHAR(40) DEFAULT 'face_self'; -- face_self, supervisor_scan, manual_correction
ALTER TABLE attendance ADD COLUMN IF NOT EXISTS is_manual_correction BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE attendance ADD COLUMN IF NOT EXISTS grace_minutes INT NOT NULL DEFAULT 0;

-- 18. Employee Admin Approval Gate (new employees require Admin approval before check-in/tracking)
ALTER TABLE employees ADD COLUMN IF NOT EXISTS approval_status VARCHAR(25) NOT NULL DEFAULT 'approved';
ALTER TABLE employees ADD COLUMN IF NOT EXISTS approved_by UUID;
ALTER TABLE employees ADD COLUMN IF NOT EXISTS approved_at TIMESTAMPTZ;
ALTER TABLE employees ADD COLUMN IF NOT EXISTS approval_note TEXT;
ALTER TABLE employees ADD COLUMN IF NOT EXISTS face_descriptor JSONB;

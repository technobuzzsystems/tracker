-- PostgreSQL. Apply after 040_siddhivinayak_workflow.sql.
-- No changes to historical payroll amounts.
ALTER TYPE attendance_status ADD VALUE IF NOT EXISTS 'pending_review';
CREATE TABLE IF NOT EXISTS field_integrity_policy(
  company_id uuid PRIMARY KEY, settings jsonb NOT NULL, updated_by uuid, updated_at timestamptz DEFAULT now());
CREATE TABLE IF NOT EXISTS field_integrity_audit(
  id bigserial PRIMARY KEY, attendance_id uuid, company_id uuid, actor uuid, action text NOT NULL,
  reason text NOT NULL, previous jsonb, decision jsonb, created_at timestamptz DEFAULT now());
CREATE INDEX IF NOT EXISTS integrity_audit_shift ON field_integrity_audit(attendance_id,id);
CREATE TABLE IF NOT EXISTS field_gps_receipts(
  session_id uuid, sampled_at timestamptz, PRIMARY KEY(session_id,sampled_at));
ALTER TABLE attendance
  ADD COLUMN IF NOT EXISTS is_reviewed boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS field_state text,
  ADD COLUMN IF NOT EXISTS field_policy jsonb,
  ADD COLUMN IF NOT EXISTS field_summary jsonb,
  ADD COLUMN IF NOT EXISTS field_flags text[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS field_version integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS field_started timestamptz,
  ADD COLUMN IF NOT EXISTS field_ended timestamptz,
  ADD COLUMN IF NOT EXISTS field_notice timestamptz,
  ADD COLUMN IF NOT EXISTS field_escalated timestamptz;
CREATE INDEX IF NOT EXISTS field_review_queue ON attendance(date,field_state) WHERE field_state IS NOT NULL;
CREATE INDEX IF NOT EXISTS field_open_shifts ON attendance(employee_id,date)
  WHERE field_started IS NOT NULL AND field_ended IS NULL;
CREATE OR REPLACE FUNCTION guard_field_attendance() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.field_state IS NOT NULL AND NEW.field_version=OLD.field_version AND
    ROW(NEW.check_in,NEW.check_out,NEW.status,NEW.work_hours,NEW.overtime_hours,NEW.deleted_at,NEW.employee_id,NEW.date)
    IS DISTINCT FROM ROW(OLD.check_in,OLD.check_out,OLD.status,OLD.work_hours,OLD.overtime_hours,OLD.deleted_at,OLD.employee_id,OLD.date)
  THEN
    RAISE EXCEPTION 'Use Attendance Review to correct a field shift';
  END IF;
  RETURN NEW;
END; $$;
DROP TRIGGER IF EXISTS field_attendance_guard ON attendance;
CREATE TRIGGER field_attendance_guard BEFORE UPDATE ON attendance FOR EACH ROW EXECUTE FUNCTION guard_field_attendance();
CREATE INDEX IF NOT EXISTS field_breaks_by_employee ON employee_breaks(employee_id,started_at DESC);
CREATE INDEX IF NOT EXISTS field_transfers_by_employee ON street_transfers(employee_id,effective_at DESC);
CREATE INDEX IF NOT EXISTS field_sessions_by_employee ON work_area_tracking_sessions(employee_id,tracking_date,started_at DESC);

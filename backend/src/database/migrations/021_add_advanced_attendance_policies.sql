BEGIN;

-- Add advanced configuration columns to attendance_policy_settings
ALTER TABLE attendance_policy_settings
ADD COLUMN IF NOT EXISTS weekly_off_days JSONB DEFAULT '[0, 6]'::jsonb,
ADD COLUMN IF NOT EXISTS early_exit_grace_minutes INTEGER DEFAULT 0,
ADD COLUMN IF NOT EXISTS overtime_threshold_minutes INTEGER DEFAULT 0,
ADD COLUMN IF NOT EXISTS absent_threshold_hours NUMERIC(4,2) DEFAULT 0.0;

-- Update the existing default policy if it doesn't have these
UPDATE attendance_policy_settings
SET 
  weekly_off_days = '[0, 6]'::jsonb,
  early_exit_grace_minutes = 0,
  overtime_threshold_minutes = 0,
  absent_threshold_hours = 0.0
WHERE weekly_off_days IS NULL;

COMMIT;

-- Optional tenant column for attendance policies (safe if already present)
ALTER TABLE attendance_policy_settings
  ADD COLUMN IF NOT EXISTS company_id UUID REFERENCES companies(id);

CREATE INDEX IF NOT EXISTS idx_attendance_policy_company
  ON attendance_policy_settings(company_id);

BEGIN;

-- Add earnings_snapshot JSONB to payslips table for storing detailed salary breakdown
-- (earned_basic, earned_hra, earned_allowances, pf, esi, professional_tax)
-- This avoids adding multiple nullable columns and is forward-compatible.
ALTER TABLE payslips
  ADD COLUMN IF NOT EXISTS earnings_snapshot JSONB;

COMMIT;

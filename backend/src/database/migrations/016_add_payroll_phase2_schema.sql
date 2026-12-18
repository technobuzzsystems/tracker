BEGIN;

-- Add is_paid to leave_types (NULLABLE, no default, no backfill)
ALTER TABLE leave_types ADD COLUMN IF NOT EXISTS is_paid BOOLEAN NULL;

-- Add exit_date to employees
ALTER TABLE employees ADD COLUMN IF NOT EXISTS exit_date DATE;

-- Add CHECK constraint for exit_date >= employment start (idempotent)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 
    FROM pg_constraint 
    WHERE conname = 'check_employees_exit_date'
    AND conrelid = 'employees'::regclass
  ) THEN
    ALTER TABLE employees 
    ADD CONSTRAINT check_employees_exit_date 
    CHECK (
      exit_date IS NULL 
      OR exit_date >= COALESCE(joining_date, hire_date)
    );
  END IF;
END $$;

-- Add index on exit_date for future queries
CREATE INDEX IF NOT EXISTS idx_employees_exit_date ON employees(exit_date);

COMMIT;

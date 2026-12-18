BEGIN;

-- 1. Modify attendance table
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'ot_status_enum') THEN
    CREATE TYPE ot_status_enum AS ENUM ('not_applicable', 'pending', 'approved', 'rejected');
  END IF;
END
$$;

ALTER TABLE attendance
ADD COLUMN IF NOT EXISTS ot_status ot_status_enum DEFAULT 'not_applicable',
ADD COLUMN IF NOT EXISTS ot_approved_by UUID REFERENCES users(id) ON DELETE SET NULL,
ADD COLUMN IF NOT EXISTS ot_approved_at TIMESTAMP WITH TIME ZONE,
ADD COLUMN IF NOT EXISTS ot_approved_hours NUMERIC DEFAULT 0;

-- 2. Create overtime_requests table
CREATE TABLE IF NOT EXISTS overtime_requests (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    employee_id UUID NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
    date DATE NOT NULL,
    expected_ot_until TIME,
    reason TEXT,
    status ot_status_enum NOT NULL DEFAULT 'pending',
    approved_by UUID REFERENCES users(id) ON DELETE SET NULL,
    approved_at TIMESTAMP WITH TIME ZONE,
    actual_hours NUMERIC DEFAULT 0,
    approved_hours NUMERIC DEFAULT 0,
    created_by UUID REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_overtime_employee_date UNIQUE (employee_id, date)
);

CREATE INDEX IF NOT EXISTS idx_overtime_requests_employee_id ON overtime_requests(employee_id);
CREATE INDEX IF NOT EXISTS idx_overtime_requests_date ON overtime_requests(date);
CREATE INDEX IF NOT EXISTS idx_overtime_requests_status ON overtime_requests(status);

-- 3. Create comp_off_credits table
CREATE TYPE comp_off_work_type AS ENUM ('holiday', 'weekly_off');
CREATE TYPE comp_off_status AS ENUM ('pending', 'approved', 'rejected');

CREATE TABLE IF NOT EXISTS comp_off_credits (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    employee_id UUID NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
    worked_date DATE NOT NULL,
    work_type comp_off_work_type NOT NULL,
    worked_hours NUMERIC NOT NULL,
    days_earned NUMERIC(4,2) NOT NULL DEFAULT 0.0, -- e.g., 0.5 or 1.0
    status comp_off_status NOT NULL DEFAULT 'pending',
    reason TEXT,
    approved_by UUID REFERENCES users(id) ON DELETE SET NULL,
    approved_at TIMESTAMP WITH TIME ZONE,
    expires_at DATE,
    created_by UUID REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_compoff_employee_date UNIQUE (employee_id, worked_date)
);

CREATE INDEX IF NOT EXISTS idx_comp_off_credits_employee_id ON comp_off_credits(employee_id);
CREATE INDEX IF NOT EXISTS idx_comp_off_credits_status ON comp_off_credits(status);

-- 4. Modify attendance_policy_settings table
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'holiday_compensation_enum') THEN
    CREATE TYPE holiday_compensation_enum AS ENUM ('comp_off', 'overtime', 'both');
  END IF;
END
$$;

ALTER TABLE attendance_policy_settings
ADD COLUMN IF NOT EXISTS holiday_work_compensation holiday_compensation_enum DEFAULT 'comp_off',
ADD COLUMN IF NOT EXISTS comp_off_validity_days INTEGER DEFAULT 30;

-- 5. Add a default "Compensatory Off" leave type if it doesn't exist
INSERT INTO leave_types (id, leave_code, leave_name, max_days, description, status)
SELECT gen_random_uuid(), 'CO', 'Compensatory Off', 0, 'Leave earned by working on holidays or weekly off days.', 'active'
WHERE NOT EXISTS (SELECT 1 FROM leave_types WHERE leave_code = 'CO');

COMMIT;

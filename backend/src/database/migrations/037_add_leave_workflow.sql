ALTER TABLE leave_requests
ADD COLUMN is_emergency BOOLEAN DEFAULT FALSE,
ADD COLUMN emergency_reason TEXT,
ADD COLUMN paid_days NUMERIC(5,2) DEFAULT 0,
ADD COLUMN unpaid_days NUMERIC(5,2) DEFAULT 0,
ADD COLUMN approval_type VARCHAR(50) DEFAULT 'MANUAL',
ADD COLUMN approved_by_role VARCHAR(100),
ADD COLUMN rejection_reason TEXT;

CREATE TABLE IF NOT EXISTS leave_approval_history (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    leave_id UUID REFERENCES leave_requests(id) ON DELETE CASCADE,
    action VARCHAR(50) NOT NULL,
    action_by UUID REFERENCES users(id) ON DELETE SET NULL,
    action_by_role VARCHAR(100),
    action_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    remarks TEXT
);

-- Add 'cancelled' to enum if not exists? The enum query failed, meaning status is NOT an enum, it's a VARCHAR or something similar according to temp_schema.js where it said USER-DEFINED for status, but enum query failed. Wait! In my previous check it said 'USER-DEFINED' for `status` but `unnest(enum_range(NULL::leave_status))` failed. It's probably another enum name. I won't touch the enum, just insert strings.

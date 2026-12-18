BEGIN;

-- -----------------------------------------------------------------------------
-- Postgres ENUM types for leave management
-- -----------------------------------------------------------------------------
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'leave_type_status') THEN
    CREATE TYPE leave_type_status AS ENUM ('active', 'inactive');
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'leave_request_status') THEN
    CREATE TYPE leave_request_status AS ENUM ('pending', 'approved', 'rejected');
  END IF;
END
$$;

-- -----------------------------------------------------------------------------
-- Table: leave_types
-- Description: Stores configurable leave categories and their entitlements.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS leave_types (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    leave_code VARCHAR(50) UNIQUE NOT NULL,
    leave_name VARCHAR(100) NOT NULL,
    max_days INTEGER NOT NULL DEFAULT 0,
    description TEXT,
    status leave_type_status NOT NULL DEFAULT 'active',
    created_by UUID REFERENCES users(id) ON DELETE SET NULL,
    updated_by UUID REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    deleted_at TIMESTAMP WITH TIME ZONE
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_leave_types_leave_code ON leave_types(leave_code);
CREATE INDEX IF NOT EXISTS idx_leave_types_status ON leave_types(status);
CREATE INDEX IF NOT EXISTS idx_leave_types_deleted_at ON leave_types(deleted_at) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_leave_types_created_by ON leave_types(created_by);
CREATE INDEX IF NOT EXISTS idx_leave_types_updated_by ON leave_types(updated_by);

-- -----------------------------------------------------------------------------
-- Table: leave_requests
-- Description: Stores employee leave requests and approval status.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS leave_requests (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    employee_id UUID NOT NULL REFERENCES employees(id) ON DELETE RESTRICT,
    leave_type_id UUID NOT NULL REFERENCES leave_types(id) ON DELETE RESTRICT,
    from_date DATE NOT NULL,
    to_date DATE NOT NULL,
    total_days NUMERIC NOT NULL,
    reason TEXT,
    status leave_request_status NOT NULL DEFAULT 'pending',
    approved_by UUID REFERENCES users(id) ON DELETE SET NULL,
    approved_at TIMESTAMP WITH TIME ZONE,
    created_by UUID REFERENCES users(id) ON DELETE SET NULL,
    updated_by UUID REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    deleted_at TIMESTAMP WITH TIME ZONE,
    CHECK (from_date <= to_date),
    CHECK (total_days >= 0)
);

CREATE INDEX IF NOT EXISTS idx_leave_requests_employee_id ON leave_requests(employee_id);
CREATE INDEX IF NOT EXISTS idx_leave_requests_leave_type_id ON leave_requests(leave_type_id);
CREATE INDEX IF NOT EXISTS idx_leave_requests_status ON leave_requests(status);
CREATE INDEX IF NOT EXISTS idx_leave_requests_deleted_at ON leave_requests(deleted_at) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_leave_requests_approved_by ON leave_requests(approved_by);
CREATE INDEX IF NOT EXISTS idx_leave_requests_created_by ON leave_requests(created_by);
CREATE INDEX IF NOT EXISTS idx_leave_requests_updated_by ON leave_requests(updated_by);

COMMIT;

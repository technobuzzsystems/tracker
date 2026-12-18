BEGIN;

-- -----------------------------------------------------------------------------
-- ENUM Types for Employees Table
-- -----------------------------------------------------------------------------
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_type
        WHERE typname = 'employee_gender'
    ) THEN
        CREATE TYPE employee_gender AS ENUM ('male', 'female', 'other');
    END IF;
END $$;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_type
        WHERE typname = 'employment_type'
    ) THEN
        CREATE TYPE employment_type AS ENUM ('full_time', 'part_time', 'contract', 'intern');
    END IF;
END $$;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_type
        WHERE typname = 'salary_type'
    ) THEN
        CREATE TYPE salary_type AS ENUM ('hourly', 'monthly', 'annual');
    END IF;
END $$;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_type
        WHERE typname = 'employee_status'
    ) THEN
        CREATE TYPE employee_status AS ENUM ('active', 'on_leave', 'terminated');
    END IF;
END $$;

-- -----------------------------------------------------------------------------
-- Table: employees
-- Description: Core HR information about staff members.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS employees (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID UNIQUE NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    employee_code VARCHAR(50) UNIQUE NOT NULL,
    
    department_id UUID NOT NULL REFERENCES departments(id) ON DELETE RESTRICT,
    designation_id UUID NOT NULL REFERENCES designations(id) ON DELETE RESTRICT,
    reporting_manager_id UUID REFERENCES employees(id) ON DELETE SET NULL,
    
    first_name VARCHAR(100) NOT NULL,
    last_name VARCHAR(100) NOT NULL,
    date_of_birth DATE,
    gender employee_gender,
    contact_number VARCHAR(20),
    
    hire_date DATE NOT NULL,
    joining_date DATE,
    employment_type employment_type NOT NULL DEFAULT 'full_time',
    salary_type salary_type NOT NULL DEFAULT 'monthly',
    status employee_status NOT NULL DEFAULT 'active',
    
    -- Audit fields
    created_by UUID REFERENCES users(id) ON DELETE SET NULL,
    updated_by UUID REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    deleted_at TIMESTAMP WITH TIME ZONE
);

-- Indexes for fast lookups
CREATE INDEX IF NOT EXISTS idx_employees_department_id ON employees(department_id);
CREATE INDEX IF NOT EXISTS idx_employees_designation_id ON employees(designation_id);
CREATE INDEX IF NOT EXISTS idx_employees_reporting_manager_id ON employees(reporting_manager_id);
CREATE INDEX IF NOT EXISTS idx_employees_status ON employees(status);

-- Index for soft deletes
CREATE INDEX IF NOT EXISTS idx_employees_deleted_at ON employees(deleted_at) WHERE deleted_at IS NULL;

-- Index on created_by and updated_by for auditing
CREATE INDEX IF NOT EXISTS idx_employees_created_by ON employees(created_by);
CREATE INDEX IF NOT EXISTS idx_employees_updated_by ON employees(updated_by);

COMMIT;

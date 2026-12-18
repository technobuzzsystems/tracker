BEGIN;

-- -----------------------------------------------------------------------------
-- ENUM Types for Payroll Module
-- -----------------------------------------------------------------------------
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_type
        WHERE typname = 'payroll_run_status'
    ) THEN
        CREATE TYPE payroll_run_status AS ENUM ('draft', 'processing', 'processed', 'finalized', 'failed');
    END IF;
END $$;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_type
        WHERE typname = 'payslip_status'
    ) THEN
        CREATE TYPE payslip_status AS ENUM ('draft', 'generated', 'paid');
    END IF;
END $$;

-- -----------------------------------------------------------------------------
-- Table: payroll_runs
-- Description: Stores payroll run periods and summary totals
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS payroll_runs (
    -- Primary Key
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    
    -- Pay Period Identification
    pay_month INTEGER NOT NULL CHECK (pay_month >= 1 AND pay_month <= 12),
    pay_year INTEGER NOT NULL CHECK (pay_year >= 2000 AND pay_year <= 2099),
    period_start DATE NOT NULL,
    period_end DATE NOT NULL,
    
    -- Status and Lifecycle
    status payroll_run_status NOT NULL DEFAULT 'draft',
    processed_at TIMESTAMP WITH TIME ZONE,
    finalized_at TIMESTAMP WITH TIME ZONE,
    
    -- Summary Totals (calculated in Phase 2)
    total_employees INTEGER DEFAULT 0,
    total_gross NUMERIC(15, 2) DEFAULT 0,
    total_deductions NUMERIC(15, 2) DEFAULT 0,
    total_net NUMERIC(15, 2) DEFAULT 0,
    
    -- Audit Fields
    created_by UUID REFERENCES users(id) ON DELETE SET NULL,
    updated_by UUID REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    deleted_at TIMESTAMP WITH TIME ZONE,
    
    -- Constraints
    CHECK (period_start <= period_end)
);

-- Indexes for payroll_runs
CREATE INDEX IF NOT EXISTS idx_payroll_runs_status ON payroll_runs(status);
CREATE INDEX IF NOT EXISTS idx_payroll_runs_period ON payroll_runs(pay_year, pay_month);
CREATE INDEX IF NOT EXISTS idx_payroll_runs_deleted_at ON payroll_runs(deleted_at) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_payroll_runs_created_by ON payroll_runs(created_by);
CREATE INDEX IF NOT EXISTS idx_payroll_runs_updated_by ON payroll_runs(updated_by);

-- Partial Unique Index for Duplicate Prevention (allows recreation after soft delete)
CREATE UNIQUE INDEX IF NOT EXISTS idx_payroll_runs_period_unique 
ON payroll_runs(pay_year, pay_month) 
WHERE deleted_at IS NULL;

-- -----------------------------------------------------------------------------
-- Table: payslips
-- Description: Stores individual employee payslips with immutable snapshots
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS payslips (
    -- Primary Key
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    
    -- Foreign Keys
    payroll_run_id UUID NOT NULL REFERENCES payroll_runs(id) ON DELETE CASCADE,
    employee_id UUID NOT NULL REFERENCES employees(id) ON DELETE RESTRICT,
    
    -- Salary Snapshots (immutable)
    salary_type_snapshot salary_type NOT NULL,
    base_salary_snapshot NUMERIC(12, 2) NOT NULL,
    
    -- Attendance/Payroll Snapshots (immutable)
    working_days INTEGER DEFAULT 0 CHECK (working_days >= 0),
    present_days INTEGER DEFAULT 0 CHECK (present_days >= 0),
    paid_leave_days INTEGER DEFAULT 0 CHECK (paid_leave_days >= 0),
    unpaid_leave_days INTEGER DEFAULT 0 CHECK (unpaid_leave_days >= 0),
    lop_days INTEGER DEFAULT 0 CHECK (lop_days >= 0),
    
    -- Monetary Snapshots (immutable)
    gross_salary NUMERIC(15, 2) DEFAULT 0 CHECK (gross_salary >= 0),
    lop_deduction NUMERIC(15, 2) DEFAULT 0 CHECK (lop_deduction >= 0),
    total_deductions NUMERIC(15, 2) DEFAULT 0 CHECK (total_deductions >= 0),
    net_salary NUMERIC(15, 2) DEFAULT 0 CHECK (net_salary >= 0),
    
    -- Status and Lifecycle
    status payslip_status NOT NULL DEFAULT 'draft',
    generated_at TIMESTAMP WITH TIME ZONE,
    
    -- Audit Fields
    created_by UUID REFERENCES users(id) ON DELETE SET NULL,
    updated_by UUID REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    deleted_at TIMESTAMP WITH TIME ZONE
);

-- Indexes for payslips
CREATE INDEX IF NOT EXISTS idx_payslips_payroll_run_id ON payslips(payroll_run_id);
CREATE INDEX IF NOT EXISTS idx_payslips_employee_id ON payslips(employee_id);
CREATE INDEX IF NOT EXISTS idx_payslips_status ON payslips(status);
CREATE INDEX IF NOT EXISTS idx_payslips_deleted_at ON payslips(deleted_at) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_payslips_created_by ON payslips(created_by);
CREATE INDEX IF NOT EXISTS idx_payslips_updated_by ON payslips(updated_by);

-- Partial Unique Index for Duplicate Prevention (allows recreation after soft delete)
CREATE UNIQUE INDEX IF NOT EXISTS idx_payslips_run_employee_unique 
ON payslips(payroll_run_id, employee_id) 
WHERE deleted_at IS NULL;

COMMIT;

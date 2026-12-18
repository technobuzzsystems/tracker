BEGIN;

-- -----------------------------------------------------------------------------
-- Table: salary_structures
-- Description: Stores the salary breakdown for each employee (one per employee).
--              fixed_gross is computed as basic + hra + allowances at query time.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS salary_structures (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    -- Foreign Key
    employee_id UUID NOT NULL REFERENCES employees(id) ON DELETE RESTRICT,

    -- Salary Components
    basic      NUMERIC(12, 2) NOT NULL,
    hra        NUMERIC(12, 2) NOT NULL DEFAULT 0,
    allowances NUMERIC(12, 2) NOT NULL DEFAULT 0,

    -- Audit Fields
    created_by UUID REFERENCES users(id) ON DELETE SET NULL,
    updated_by UUID REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,

    -- Constraints
    CONSTRAINT salary_structures_basic_positive   CHECK (basic      > 0),
    CONSTRAINT salary_structures_hra_nonneg       CHECK (hra        >= 0),
    CONSTRAINT salary_structures_allowances_nonneg CHECK (allowances >= 0)
);

-- One salary structure per employee
CREATE UNIQUE INDEX IF NOT EXISTS idx_salary_structures_employee_id
    ON salary_structures(employee_id);

-- Fast lookup by employee
CREATE INDEX IF NOT EXISTS idx_salary_structures_created_by
    ON salary_structures(created_by);
CREATE INDEX IF NOT EXISTS idx_salary_structures_updated_by
    ON salary_structures(updated_by);

COMMIT;

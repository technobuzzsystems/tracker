BEGIN;

-- ENUM for Tax Regimes
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'tax_regime_type') THEN
        CREATE TYPE tax_regime_type AS ENUM ('old', 'new');
    END IF;
END $$;

-- ENUM for Declaration Status
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'declaration_status_type') THEN
        CREATE TYPE declaration_status_type AS ENUM ('draft', 'submitted', 'approved', 'rejected');
    END IF;
END $$;

-- Table: employee_tax_profiles
-- Stores the chosen regime for a financial year
CREATE TABLE IF NOT EXISTS employee_tax_profiles (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    employee_id UUID NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
    financial_year VARCHAR(9) NOT NULL, -- e.g., '2026-2027'
    regime tax_regime_type NOT NULL DEFAULT 'new',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(employee_id, financial_year)
);

CREATE INDEX IF NOT EXISTS idx_tax_profiles_emp_fy ON employee_tax_profiles(employee_id, financial_year);

-- Table: tax_declarations
-- Stores investment declarations for HRA, 80C, 80D, etc.
CREATE TABLE IF NOT EXISTS tax_declarations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    employee_id UUID NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
    financial_year VARCHAR(9) NOT NULL, -- e.g., '2026-2027'
    
    -- JSONB columns for flexible schema
    section_80c JSONB DEFAULT '{}',
    section_80d JSONB DEFAULT '{}',
    hra_details JSONB DEFAULT '{}',
    lta_details JSONB DEFAULT '{}',
    other_deductions JSONB DEFAULT '{}',
    
    status declaration_status_type NOT NULL DEFAULT 'draft',
    
    created_by UUID REFERENCES users(id) ON DELETE SET NULL,
    updated_by UUID REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    
    UNIQUE(employee_id, financial_year)
);

CREATE INDEX IF NOT EXISTS idx_tax_declarations_emp_fy ON tax_declarations(employee_id, financial_year);

COMMIT;

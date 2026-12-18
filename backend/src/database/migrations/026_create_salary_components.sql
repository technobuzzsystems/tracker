-- 026_create_salary_components.sql

CREATE TABLE IF NOT EXISTS salary_components (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    company_id UUID REFERENCES companies(id) ON DELETE CASCADE,
    branch_id UUID REFERENCES branches(id) ON DELETE CASCADE,
    name VARCHAR(100) NOT NULL,
    type VARCHAR(20) NOT NULL CHECK (type IN ('earning', 'deduction')),
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    created_by UUID REFERENCES users(id) ON DELETE SET NULL,
    updated_by UUID REFERENCES users(id) ON DELETE SET NULL
);

-- Alter salary_structures to support JSON dynamic components
ALTER TABLE salary_structures ADD COLUMN IF NOT EXISTS earnings JSONB DEFAULT '{}';
ALTER TABLE salary_structures ADD COLUMN IF NOT EXISTS deductions JSONB DEFAULT '{}';

-- Alter payslips to support deductions snapshot
ALTER TABLE payslips ADD COLUMN IF NOT EXISTS deductions_snapshot JSONB DEFAULT '{}';

-- (Optional) If we want to make the component name unique within a company:
CREATE UNIQUE INDEX IF NOT EXISTS idx_salary_components_name_company ON salary_components (name, company_id) WHERE company_id IS NOT NULL;

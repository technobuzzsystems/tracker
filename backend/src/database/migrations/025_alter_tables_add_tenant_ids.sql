BEGIN;

-- 1. Add company_id and branch_id to existing tables as NULLABLE first
ALTER TABLE departments 
    ADD COLUMN IF NOT EXISTS company_id UUID,
    ADD COLUMN IF NOT EXISTS branch_id UUID;

ALTER TABLE designations 
    ADD COLUMN IF NOT EXISTS company_id UUID;

ALTER TABLE employees 
    ADD COLUMN IF NOT EXISTS company_id UUID,
    ADD COLUMN IF NOT EXISTS branch_id UUID;

ALTER TABLE attendance 
    ADD COLUMN IF NOT EXISTS branch_id UUID;

ALTER TABLE payroll_runs 
    ADD COLUMN IF NOT EXISTS company_id UUID,
    ADD COLUMN IF NOT EXISTS branch_id UUID;

ALTER TABLE holidays 
    ADD COLUMN IF NOT EXISTS branch_id UUID;

-- 2. Create a default "Legacy Company" and "Headquarters Branch" for existing data if they don't exist
DO $$
DECLARE
    v_company_id UUID;
    v_branch_id UUID;
BEGIN
    SELECT id INTO v_company_id FROM companies WHERE name = 'Legacy Company' LIMIT 1;
    
    IF v_company_id IS NULL THEN
        INSERT INTO companies (name, email, status)
        VALUES ('Legacy Company', 'admin@legacy.com', 'active')
        RETURNING id INTO v_company_id;
    END IF;

    SELECT id INTO v_branch_id FROM branches WHERE branch_name = 'Headquarters' LIMIT 1;
    
    IF v_branch_id IS NULL THEN
        INSERT INTO branches (company_id, branch_name, branch_code, status)
        VALUES (v_company_id, 'Headquarters', 'HQ', 'active')
        RETURNING id INTO v_branch_id;
    END IF;

    -- Update departments
    UPDATE departments SET company_id = v_company_id, branch_id = v_branch_id WHERE company_id IS NULL OR branch_id IS NULL;
    -- Update designations
    UPDATE designations SET company_id = v_company_id WHERE company_id IS NULL;
    -- Update employees
    UPDATE employees SET company_id = v_company_id, branch_id = v_branch_id WHERE company_id IS NULL OR branch_id IS NULL;
    -- Update attendance
    UPDATE attendance SET branch_id = v_branch_id WHERE branch_id IS NULL;
    -- Update payroll_runs
    UPDATE payroll_runs SET company_id = v_company_id, branch_id = v_branch_id WHERE company_id IS NULL OR branch_id IS NULL;
    -- Update holidays
    UPDATE holidays SET branch_id = v_branch_id WHERE branch_id IS NULL;
END $$;

-- 3. Add Foreign Key Constraints (wrap in DO block to avoid duplicate errors)
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_departments_company') THEN
        ALTER TABLE departments ADD CONSTRAINT fk_departments_company FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE CASCADE;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_departments_branch') THEN
        ALTER TABLE departments ADD CONSTRAINT fk_departments_branch FOREIGN KEY (branch_id) REFERENCES branches(id) ON DELETE CASCADE;
    END IF;

    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_designations_company') THEN
        ALTER TABLE designations ADD CONSTRAINT fk_designations_company FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE CASCADE;
    END IF;

    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_employees_company') THEN
        ALTER TABLE employees ADD CONSTRAINT fk_employees_company FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE CASCADE;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_employees_branch') THEN
        ALTER TABLE employees ADD CONSTRAINT fk_employees_branch FOREIGN KEY (branch_id) REFERENCES branches(id) ON DELETE CASCADE;
    END IF;

    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_attendance_branch') THEN
        ALTER TABLE attendance ADD CONSTRAINT fk_attendance_branch FOREIGN KEY (branch_id) REFERENCES branches(id) ON DELETE CASCADE;
    END IF;

    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_payroll_runs_company') THEN
        ALTER TABLE payroll_runs ADD CONSTRAINT fk_payroll_runs_company FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE CASCADE;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_payroll_runs_branch') THEN
        ALTER TABLE payroll_runs ADD CONSTRAINT fk_payroll_runs_branch FOREIGN KEY (branch_id) REFERENCES branches(id) ON DELETE CASCADE;
    END IF;

    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_holidays_branch') THEN
        ALTER TABLE holidays ADD CONSTRAINT fk_holidays_branch FOREIGN KEY (branch_id) REFERENCES branches(id) ON DELETE CASCADE;
    END IF;
END $$;

-- 4. Alter columns to NOT NULL where applicable
ALTER TABLE departments ALTER COLUMN company_id SET NOT NULL, ALTER COLUMN branch_id SET NOT NULL;
ALTER TABLE designations ALTER COLUMN company_id SET NOT NULL;
ALTER TABLE employees ALTER COLUMN company_id SET NOT NULL, ALTER COLUMN branch_id SET NOT NULL;
ALTER TABLE attendance ALTER COLUMN branch_id SET NOT NULL;
ALTER TABLE payroll_runs ALTER COLUMN company_id SET NOT NULL; -- branch_id can be null if payroll is generated for entire company
ALTER TABLE holidays ALTER COLUMN branch_id SET NOT NULL;

-- 5. Add Indexes
CREATE INDEX IF NOT EXISTS idx_departments_company_id ON departments(company_id);
CREATE INDEX IF NOT EXISTS idx_departments_branch_id ON departments(branch_id);
CREATE INDEX IF NOT EXISTS idx_designations_company_id ON designations(company_id);
CREATE INDEX IF NOT EXISTS idx_employees_company_id ON employees(company_id);
CREATE INDEX IF NOT EXISTS idx_employees_branch_id ON employees(branch_id);
CREATE INDEX IF NOT EXISTS idx_attendance_branch_id ON attendance(branch_id);
CREATE INDEX IF NOT EXISTS idx_payroll_runs_company_id ON payroll_runs(company_id);
CREATE INDEX IF NOT EXISTS idx_payroll_runs_branch_id ON payroll_runs(branch_id);
CREATE INDEX IF NOT EXISTS idx_holidays_branch_id ON holidays(branch_id);

-- Also add 'Company Admin' and 'Branch Admin' and 'Super Admin' to roles if not exists
INSERT INTO roles (name, description) VALUES ('Super Admin', 'System-wide administrator') ON CONFLICT (name) DO NOTHING;
INSERT INTO roles (name, description) VALUES ('Company Admin', 'Company-wide administrator') ON CONFLICT (name) DO NOTHING;
INSERT INTO roles (name, description) VALUES ('Branch Admin', 'Branch-level administrator') ON CONFLICT (name) DO NOTHING;

COMMIT;

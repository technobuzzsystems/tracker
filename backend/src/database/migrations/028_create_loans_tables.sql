CREATE TABLE IF NOT EXISTS loan_policies (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    company_id UUID REFERENCES companies(id) ON DELETE CASCADE,
    interest_type VARCHAR(50) DEFAULT 'FLAT', -- 'NONE', 'FLAT', 'REDUCING_BALANCE'
    default_interest_rate DECIMAL(5,2) DEFAULT 0.00,
    emi_start_rule VARCHAR(50) DEFAULT 'NEXT_PAYROLL', -- 'NEXT_PAYROLL', 'SAME_PAYROLL', 'PRO_RATA'
    emi_calculation VARCHAR(50) DEFAULT 'AUTO', -- 'AUTO', 'MANUAL'
    max_installments INTEGER DEFAULT 24,
    allow_early_closure BOOLEAN DEFAULT true,
    allow_part_payment BOOLEAN DEFAULT true,
    approval_workflow VARCHAR(50) DEFAULT 'COMPANY_ADMIN', -- 'BRANCH_TO_COMPANY', 'COMPANY_ADMIN', 'BRANCH_ADMIN'
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(company_id)
);

CREATE TABLE IF NOT EXISTS loan_types (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    company_id UUID REFERENCES companies(id) ON DELETE CASCADE,
    name VARCHAR(100) NOT NULL, 
    description TEXT,
    interest_type VARCHAR(50), 
    interest_rate DECIMAL(5,2), 
    max_amount DECIMAL(12,2),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS loans (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    company_id UUID REFERENCES companies(id) ON DELETE CASCADE,
    employee_id UUID REFERENCES employees(id) ON DELETE CASCADE,
    loan_type_id UUID REFERENCES loan_types(id) ON DELETE RESTRICT,
    principal_amount DECIMAL(12,2) NOT NULL,
    interest_rate DECIMAL(5,2) DEFAULT 0.00,
    interest_type VARCHAR(50) DEFAULT 'FLAT',
    duration_months INTEGER NOT NULL,
    emi_amount DECIMAL(12,2) NOT NULL,
    total_repayment DECIMAL(12,2) NOT NULL,
    remaining_balance DECIMAL(12,2) NOT NULL,
    status VARCHAR(50) DEFAULT 'PENDING', -- 'PENDING', 'APPROVED', 'REJECTED', 'ACTIVE', 'CLOSED'
    approval_stage VARCHAR(50) DEFAULT 'PENDING_BRANCH', -- 'PENDING_BRANCH', 'PENDING_COMPANY', 'APPROVED'
    applied_date DATE DEFAULT CURRENT_DATE,
    approved_by_branch_admin UUID REFERENCES users(id),
    approved_by_company_admin UUID REFERENCES users(id),
    approval_date DATE,
    emi_start_date DATE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS loan_repayments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    loan_id UUID REFERENCES loans(id) ON DELETE CASCADE,
    payslip_id UUID, 
    repayment_date DATE NOT NULL,
    amount DECIMAL(12,2) NOT NULL,
    principal_component DECIMAL(12,2),
    interest_component DECIMAL(12,2),
    repayment_type VARCHAR(50) DEFAULT 'PAYROLL', -- 'PAYROLL', 'MANUAL_CLOSURE', 'PART_PAYMENT'
    notes TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Triggers for updated_at
DROP TRIGGER IF EXISTS update_loan_policies_updated_at ON loan_policies;
CREATE TRIGGER update_loan_policies_updated_at
    BEFORE UPDATE ON loan_policies
    FOR EACH ROW
    EXECUTE FUNCTION update_modified_column();

DROP TRIGGER IF EXISTS update_loan_types_updated_at ON loan_types;
CREATE TRIGGER update_loan_types_updated_at
    BEFORE UPDATE ON loan_types
    FOR EACH ROW
    EXECUTE FUNCTION update_modified_column();

DROP TRIGGER IF EXISTS update_loans_updated_at ON loans;
CREATE TRIGGER update_loans_updated_at
    BEFORE UPDATE ON loans
    FOR EACH ROW
    EXECUTE FUNCTION update_modified_column();

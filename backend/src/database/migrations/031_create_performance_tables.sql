-- Migration: Create Performance Management Tables

-- 1. Performance Cycles
CREATE TABLE IF NOT EXISTS performance_cycles (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    company_id UUID REFERENCES companies(id) ON DELETE CASCADE,
    name VARCHAR(255) NOT NULL,
    start_date DATE NOT NULL,
    end_date DATE NOT NULL,
    status VARCHAR(50) DEFAULT 'ACTIVE',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    deleted_at TIMESTAMP WITH TIME ZONE NULL
);

-- 2. Performance KPIs
CREATE TABLE IF NOT EXISTS performance_kpis (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    company_id UUID REFERENCES companies(id) ON DELETE CASCADE,
    name VARCHAR(255) NOT NULL,
    weight DECIMAL(5,2) NOT NULL,
    description TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    deleted_at TIMESTAMP WITH TIME ZONE NULL
);

-- 3. Employee Performances (Main evaluation record for a cycle)
CREATE TABLE IF NOT EXISTS employee_performances (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    employee_id UUID REFERENCES employees(id) ON DELETE CASCADE,
    cycle_id UUID REFERENCES performance_cycles(id) ON DELETE CASCADE,
    branch_rating DECIMAL(3,2) NULL,
    company_rating DECIMAL(3,2) NULL,
    final_rating DECIMAL(3,2) NULL,
    status VARCHAR(50) DEFAULT 'PENDING_SELF_REVIEW',
    self_review_submitted_at TIMESTAMP WITH TIME ZONE NULL,
    branch_review_submitted_at TIMESTAMP WITH TIME ZONE NULL,
    company_review_submitted_at TIMESTAMP WITH TIME ZONE NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    deleted_at TIMESTAMP WITH TIME ZONE NULL,
    UNIQUE(employee_id, cycle_id)
);

-- 4. Employee KPIs (Assigned KPIs)
CREATE TABLE IF NOT EXISTS employee_kpis (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    performance_id UUID REFERENCES employee_performances(id) ON DELETE CASCADE,
    kpi_id UUID REFERENCES performance_kpis(id) ON DELETE CASCADE,
    branch_admin_rating INT NULL, -- out of 5
    branch_admin_comments TEXT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    deleted_at TIMESTAMP WITH TIME ZONE NULL,
    UNIQUE(performance_id, kpi_id)
);

-- 5. Performance Self Reviews
CREATE TABLE IF NOT EXISTS performance_self_reviews (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    performance_id UUID REFERENCES employee_performances(id) ON DELETE CASCADE,
    achievements TEXT,
    challenges TEXT,
    learning TEXT,
    future_goals TEXT,
    comments TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    deleted_at TIMESTAMP WITH TIME ZONE NULL,
    UNIQUE(performance_id)
);

-- Apply Updated_At triggers (assuming trigger function handle_updated_at exists from previous migrations)
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_proc WHERE proname = 'handle_updated_at') THEN
        CREATE TRIGGER trg_performance_cycles_updated_at BEFORE UPDATE ON performance_cycles FOR EACH ROW EXECUTE FUNCTION handle_updated_at();
        CREATE TRIGGER trg_performance_kpis_updated_at BEFORE UPDATE ON performance_kpis FOR EACH ROW EXECUTE FUNCTION handle_updated_at();
        CREATE TRIGGER trg_employee_performances_updated_at BEFORE UPDATE ON employee_performances FOR EACH ROW EXECUTE FUNCTION handle_updated_at();
        CREATE TRIGGER trg_employee_kpis_updated_at BEFORE UPDATE ON employee_kpis FOR EACH ROW EXECUTE FUNCTION handle_updated_at();
        CREATE TRIGGER trg_performance_self_reviews_updated_at BEFORE UPDATE ON performance_self_reviews FOR EACH ROW EXECUTE FUNCTION handle_updated_at();
    END IF;
END $$;

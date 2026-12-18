-- Migration: 034_create_challan_history_table.sql
-- Description: Create challan_history table for EPFO compliance

CREATE TABLE IF NOT EXISTS challan_history (
    id SERIAL PRIMARY KEY,
    wage_month VARCHAR(20) NOT NULL,
    trrn VARCHAR(50) NOT NULL,
    amount DECIMAL(10,2) NOT NULL,
    status VARCHAR(50) DEFAULT 'PAID',
    payment_date DATE,
    company_id UUID REFERENCES companies(id),
    branch_id UUID REFERENCES branches(id),
    receipt_url TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    created_by UUID REFERENCES users(id),
    updated_by UUID REFERENCES users(id)
);

CREATE INDEX idx_challan_history_wage_month ON challan_history(wage_month);
CREATE INDEX idx_challan_history_trrn ON challan_history(trrn);

-- Apply updated_at trigger if it exists
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_proc WHERE proname = 'update_updated_at_column') THEN
        CREATE TRIGGER update_challan_history_updated_at
        BEFORE UPDATE ON challan_history
        FOR EACH ROW
        EXECUTE FUNCTION update_updated_at_column();
    END IF;
END $$;

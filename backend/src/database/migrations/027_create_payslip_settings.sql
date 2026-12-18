-- 027_create_payslip_settings.sql

CREATE TABLE IF NOT EXISTS payslip_display_settings (
    company_id UUID PRIMARY KEY REFERENCES companies(id) ON DELETE CASCADE,
    show_basic BOOLEAN DEFAULT true,
    show_hra BOOLEAN DEFAULT true,
    show_medical BOOLEAN DEFAULT true,
    show_travel BOOLEAN DEFAULT true,
    show_other_allowances BOOLEAN DEFAULT true,
    show_overtime BOOLEAN DEFAULT true,
    show_gross BOOLEAN DEFAULT true,
    show_pf BOOLEAN DEFAULT true,
    show_esi BOOLEAN DEFAULT true,
    show_professional_tax BOOLEAN DEFAULT true,
    show_unpaid_leaves BOOLEAN DEFAULT true,
    show_total_deductions BOOLEAN DEFAULT true,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

BEGIN;

-- Insert default company settings if they do not already exist
INSERT INTO company_settings (setting_key, setting_value) 
VALUES 
    ('company_name', '"TechnoBuzz Systems"'),
    ('company_email', '"contact@technobuzz.com"'),
    ('company_phone', '"+91-0000000000"'),
    ('timezone', '"Asia/Kolkata"'),
    ('currency', '"INR"'),
    ('payroll_cycle', '"Monthly"'),
    ('financial_year_start', '"April"'),
    ('working_days_per_week', '5')
ON CONFLICT (setting_key) DO NOTHING;

COMMIT;

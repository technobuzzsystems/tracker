BEGIN;

-- Insert default roles if they do not already exist
INSERT INTO roles (name, description) 
VALUES 
    ('Admin', 'System administrator with full access to all modules.'),
    ('HR', 'Human Resources manager with access to employees, payroll, and attendance.'),
    ('Employee', 'Standard employee access for self-service portal.')
ON CONFLICT (name) DO NOTHING;

COMMIT;

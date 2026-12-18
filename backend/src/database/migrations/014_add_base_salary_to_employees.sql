BEGIN;

-- Add base_salary to employees table. 
-- Made nullable to avoid breaking existing employee records.
ALTER TABLE employees ADD COLUMN base_salary NUMERIC(12, 2) NULL;

COMMIT;

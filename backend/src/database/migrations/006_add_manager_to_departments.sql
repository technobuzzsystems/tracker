BEGIN;

-- -----------------------------------------------------------------------------
-- Migration: Add manager_id to departments
-- Description: Resolves the circular dependency between departments and employees
--              by adding the manager_id foreign key after both tables exist.
-- -----------------------------------------------------------------------------

-- Add the manager_id column
ALTER TABLE departments
ADD COLUMN IF NOT EXISTS manager_id UUID;

-- Add the foreign key constraint pointing to the employees table
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'fk_departments_manager'
    ) THEN
        ALTER TABLE departments
        ADD CONSTRAINT fk_departments_manager
        FOREIGN KEY (manager_id)
        REFERENCES employees(id)
        ON DELETE SET NULL;
    END IF;
END $$;

-- Add an index for fast lookups
CREATE INDEX IF NOT EXISTS idx_departments_manager_id ON departments(manager_id);

COMMIT;

BEGIN;

-- -----------------------------------------------------------------------------
-- Function: update_modified_column
-- Description: Reusable trigger function to automatically update the updated_at
--              timestamp whenever a row is modified.
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION update_modified_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$$ language 'plpgsql';

-- -----------------------------------------------------------------------------
-- Apply Triggers to Tables
-- -----------------------------------------------------------------------------

-- roles
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_trigger
        WHERE tgname = 'update_roles_modtime'
    ) THEN
        CREATE TRIGGER update_roles_modtime
        BEFORE UPDATE ON roles
        FOR EACH ROW EXECUTE FUNCTION update_modified_column();
    END IF;
END $$;

-- users
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_trigger
        WHERE tgname = 'update_users_modtime'
    ) THEN
        CREATE TRIGGER update_users_modtime
        BEFORE UPDATE ON users
        FOR EACH ROW EXECUTE FUNCTION update_modified_column();
    END IF;
END $$;

-- departments
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_trigger
        WHERE tgname = 'update_departments_modtime'
    ) THEN
        CREATE TRIGGER update_departments_modtime
        BEFORE UPDATE ON departments
        FOR EACH ROW EXECUTE FUNCTION update_modified_column();
    END IF;
END $$;

-- designations
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_trigger
        WHERE tgname = 'update_designations_modtime'
    ) THEN
        CREATE TRIGGER update_designations_modtime
        BEFORE UPDATE ON designations
        FOR EACH ROW EXECUTE FUNCTION update_modified_column();
    END IF;
END $$;

-- employees
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_trigger
        WHERE tgname = 'update_employees_modtime'
    ) THEN
        CREATE TRIGGER update_employees_modtime
        BEFORE UPDATE ON employees
        FOR EACH ROW EXECUTE FUNCTION update_modified_column();
    END IF;
END $$;

-- holidays
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_trigger
        WHERE tgname = 'update_holidays_modtime'
    ) THEN
        CREATE TRIGGER update_holidays_modtime
        BEFORE UPDATE ON holidays
        FOR EACH ROW EXECUTE FUNCTION update_modified_column();
    END IF;
END $$;

-- company_settings
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_trigger
        WHERE tgname = 'update_company_settings_modtime'
    ) THEN
        CREATE TRIGGER update_company_settings_modtime
        BEFORE UPDATE ON company_settings
        FOR EACH ROW EXECUTE FUNCTION update_modified_column();
    END IF;
END $$;

-- Note: audit_logs is intentionally omitted because it is immutable.

COMMIT;

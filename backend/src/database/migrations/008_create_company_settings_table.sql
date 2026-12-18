BEGIN;

-- -----------------------------------------------------------------------------
-- Table: company_settings
-- Description: Stores global configurations (e.g., timezone, fiscal year start, 
--              company name, payroll cycle configuration).
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS company_settings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    setting_key VARCHAR(100) UNIQUE NOT NULL,
    setting_value JSONB NOT NULL,
    
    -- Audit fields
    created_by UUID REFERENCES users(id) ON DELETE SET NULL,
    updated_by UUID REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    deleted_at TIMESTAMP WITH TIME ZONE
);

-- Index on setting_key for rapid configuration lookups
CREATE INDEX IF NOT EXISTS idx_company_settings_key ON company_settings(setting_key);

-- Index for soft deletes
CREATE INDEX IF NOT EXISTS idx_company_settings_deleted_at ON company_settings(deleted_at) WHERE deleted_at IS NULL;

-- Index on created_by and updated_by for auditing
CREATE INDEX IF NOT EXISTS idx_company_settings_created_by ON company_settings(created_by);
CREATE INDEX IF NOT EXISTS idx_company_settings_updated_by ON company_settings(updated_by);

COMMIT;

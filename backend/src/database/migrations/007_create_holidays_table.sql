BEGIN;

-- -----------------------------------------------------------------------------
-- Table: holidays
-- Description: Tracks public holidays and company-wide days off.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS holidays (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(150) NOT NULL,
    holiday_date DATE NOT NULL,
    holiday_year INTEGER, -- e.g., 2024. Can be NULL for recurring holidays
    is_recurring BOOLEAN DEFAULT false, -- If true, applies every year on the same day/month
    
    -- Audit fields
    created_by UUID REFERENCES users(id) ON DELETE SET NULL,
    updated_by UUID REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    deleted_at TIMESTAMP WITH TIME ZONE
);

-- Index on the date for rapid filtering (e.g., "get all holidays this year")
CREATE INDEX IF NOT EXISTS idx_holidays_date ON holidays(holiday_date);

-- Index for soft deletes
CREATE INDEX IF NOT EXISTS idx_holidays_deleted_at ON holidays(deleted_at) WHERE deleted_at IS NULL;

-- Index on created_by and updated_by for auditing
CREATE INDEX IF NOT EXISTS idx_holidays_created_by ON holidays(created_by);
CREATE INDEX IF NOT EXISTS idx_holidays_updated_by ON holidays(updated_by);

COMMIT;

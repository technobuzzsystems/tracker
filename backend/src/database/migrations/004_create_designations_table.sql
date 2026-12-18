BEGIN;

-- -----------------------------------------------------------------------------
-- Table: designations
-- Description: Stores job titles and hierarchical levels mapped to specific 
--              departments.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS designations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    department_id UUID NOT NULL REFERENCES departments(id) ON DELETE RESTRICT,
    designation_code VARCHAR(20) UNIQUE NOT NULL,
    title VARCHAR(100) NOT NULL,
    level INTEGER, -- Used for internal hierarchy mapping (e.g., 1 for entry, 5 for director)
    
    -- Audit fields
    created_by UUID REFERENCES users(id) ON DELETE SET NULL,
    updated_by UUID REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    deleted_at TIMESTAMP WITH TIME ZONE,
    
    -- Composite unique constraint
    CONSTRAINT unique_department_title UNIQUE (department_id, title)
);

-- Index on department_id for fast joins and lookups
CREATE INDEX IF NOT EXISTS idx_designations_department_id ON designations(department_id);

-- Index for soft deletes
CREATE INDEX IF NOT EXISTS idx_designations_deleted_at ON designations(deleted_at) WHERE deleted_at IS NULL;

-- Index on created_by and updated_by for auditing
CREATE INDEX IF NOT EXISTS idx_designations_created_by ON designations(created_by);
CREATE INDEX IF NOT EXISTS idx_designations_updated_by ON designations(updated_by);

COMMIT;

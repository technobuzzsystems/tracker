BEGIN;

CREATE TABLE IF NOT EXISTS branches (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    branch_name VARCHAR(255) NOT NULL,
    branch_code VARCHAR(50),
    address TEXT,
    state VARCHAR(100),
    manager UUID REFERENCES employees(id) ON DELETE SET NULL, -- will add later, wait we can't reference employees before employees exist, but employees table already exists.
    phone VARCHAR(20),
    status VARCHAR(50) DEFAULT 'active',
    
    created_by UUID REFERENCES users(id) ON DELETE SET NULL,
    updated_by UUID REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    deleted_at TIMESTAMP WITH TIME ZONE
);

CREATE INDEX IF NOT EXISTS idx_branches_company_id ON branches(company_id);
CREATE INDEX IF NOT EXISTS idx_branches_status ON branches(status);
CREATE INDEX IF NOT EXISTS idx_branches_deleted_at ON branches(deleted_at) WHERE deleted_at IS NULL;

DO $$ 
BEGIN 
    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='branches' AND column_name='name') THEN
        IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='branches' AND column_name='branch_name') THEN
            ALTER TABLE branches RENAME COLUMN name TO branch_name; 
        ELSE
            -- If both exist, just make name nullable so inserts don't fail
            ALTER TABLE branches ALTER COLUMN name DROP NOT NULL;
        END IF;
    END IF; 
END $$;

ALTER TABLE branches ADD COLUMN IF NOT EXISTS branch_name VARCHAR(255);
ALTER TABLE branches ADD COLUMN IF NOT EXISTS branch_code VARCHAR(50);
ALTER TABLE branches ADD COLUMN IF NOT EXISTS phone VARCHAR(20);
ALTER TABLE branches ADD COLUMN IF NOT EXISTS address TEXT;
ALTER TABLE branches ADD COLUMN IF NOT EXISTS company_id UUID;

COMMIT;

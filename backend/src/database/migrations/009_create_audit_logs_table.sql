BEGIN;

-- -----------------------------------------------------------------------------
-- Table: audit_logs
-- Description: Immutable ledger that tracks sensitive actions (creates, updates, 
--              deletes) for compliance and security auditing.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS audit_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES users(id) ON DELETE SET NULL, -- Nullable for system-generated events
    action VARCHAR(50) NOT NULL, -- e.g., 'CREATE', 'UPDATE', 'DELETE', 'LOGIN_FAILED'
    entity_type VARCHAR(100) NOT NULL, -- e.g., 'EMPLOYEE', 'PAYROLL', 'DEPARTMENT'
    entity_id UUID, -- ID of the record being modified (if applicable)
    
    module_name VARCHAR(100), -- For easier filtering of audit records
    request_id UUID, -- For request tracing across microservices/logs
    
    old_values JSONB, -- The record state before the action
    new_values JSONB, -- The record state after the action
    ip_address VARCHAR(45), -- Supports IPv6 length
    user_agent TEXT, -- Browser/client making the request
    
    -- Audit logs are immutable, so they only need a creation timestamp
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Indexes for rapid auditing and forensic searches
CREATE INDEX IF NOT EXISTS idx_audit_logs_user_id ON audit_logs(user_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_entity_type_id ON audit_logs(entity_type, entity_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at ON audit_logs(created_at);

COMMIT;

-- employee_import_sessions table
CREATE TABLE IF NOT EXISTS employee_import_sessions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    uploaded_by UUID NOT NULL REFERENCES users(id),
    original_file_name VARCHAR(255) NOT NULL,
    total_rows INTEGER NOT NULL DEFAULT 0,
    valid_rows INTEGER NOT NULL DEFAULT 0,
    invalid_rows INTEGER NOT NULL DEFAULT 0,
    status VARCHAR(50) NOT NULL DEFAULT 'pending',
    expires_at TIMESTAMP WITH TIME ZONE NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    confirmed_at TIMESTAMP WITH TIME ZONE
);

-- employee_import_rows table
CREATE TABLE IF NOT EXISTS employee_import_rows (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    import_session_id UUID NOT NULL REFERENCES employee_import_sessions(id) ON DELETE CASCADE,
    row_number INTEGER NOT NULL,
    normalized_data JSONB NOT NULL,
    is_valid BOOLEAN NOT NULL DEFAULT false,
    validation_errors JSONB,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Indexes for performance
CREATE INDEX IF NOT EXISTS idx_emp_import_sessions_uploaded_by ON employee_import_sessions(uploaded_by);
CREATE INDEX IF NOT EXISTS idx_emp_import_sessions_status ON employee_import_sessions(status);
CREATE INDEX IF NOT EXISTS idx_emp_import_rows_session_id ON employee_import_rows(import_session_id);
CREATE INDEX IF NOT EXISTS idx_emp_import_rows_is_valid ON employee_import_rows(is_valid);

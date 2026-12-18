BEGIN;

CREATE TYPE attendance_status AS ENUM ('present', 'absent', 'half_day', 'on_leave');

CREATE TABLE IF NOT EXISTS attendance (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    employee_id UUID NOT NULL REFERENCES employees(id) ON DELETE RESTRICT,
    date DATE NOT NULL,
    status attendance_status NOT NULL,
    check_in TIME,
    check_out TIME,
    work_hours NUMERIC,
    overtime_hours NUMERIC,
    remarks TEXT,
    
    created_by UUID REFERENCES users(id) ON DELETE SET NULL,
    updated_by UUID REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    deleted_at TIMESTAMP WITH TIME ZONE,
    
    CONSTRAINT uq_attendance_employee_date UNIQUE (employee_id, date)
);

CREATE INDEX IF NOT EXISTS idx_attendance_employee_id ON attendance(employee_id);
CREATE INDEX IF NOT EXISTS idx_attendance_date ON attendance(date);
CREATE INDEX IF NOT EXISTS idx_attendance_status ON attendance(status);
CREATE INDEX IF NOT EXISTS idx_attendance_deleted_at ON attendance(deleted_at) WHERE deleted_at IS NULL;

-- Import tables
CREATE TABLE IF NOT EXISTS attendance_import_sessions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    uploaded_by UUID NOT NULL REFERENCES users(id),
    original_file_name VARCHAR(255) NOT NULL,
    total_rows INTEGER NOT NULL DEFAULT 0,
    valid_rows INTEGER NOT NULL DEFAULT 0,
    invalid_rows INTEGER NOT NULL DEFAULT 0,
    status VARCHAR(50) NOT NULL DEFAULT 'pending',
    expires_at TIMESTAMP WITH TIME ZONE NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    confirmed_at TIMESTAMP WITH TIME ZONE,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS attendance_import_rows (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    import_session_id UUID NOT NULL REFERENCES attendance_import_sessions(id) ON DELETE CASCADE,
    row_number INTEGER NOT NULL,
    normalized_data JSONB NOT NULL,
    is_valid BOOLEAN NOT NULL DEFAULT false,
    validation_errors JSONB,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_att_import_sessions_uploaded_by ON attendance_import_sessions(uploaded_by);
CREATE INDEX IF NOT EXISTS idx_att_import_sessions_status ON attendance_import_sessions(status);
CREATE INDEX IF NOT EXISTS idx_att_import_rows_session_id ON attendance_import_rows(import_session_id);
CREATE INDEX IF NOT EXISTS idx_att_import_rows_is_valid ON attendance_import_rows(is_valid);

COMMIT;

BEGIN;

-- -----------------------------------------------------------------------------
-- Table: biometric_import_sessions
-- Description: Mirrors attendance_import_sessions for the new punch log import flow.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS biometric_import_sessions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    uploaded_by UUID NOT NULL REFERENCES users(id),
    original_file_name VARCHAR(255) NOT NULL,
    total_punches INTEGER NOT NULL DEFAULT 0,
    valid_punches INTEGER NOT NULL DEFAULT 0,
    invalid_punches INTEGER NOT NULL DEFAULT 0,
    status VARCHAR(50) NOT NULL DEFAULT 'pending',
    -- Processing status
    processing_status VARCHAR(50) DEFAULT 'not_started',
    processed_at TIMESTAMP WITH TIME ZONE,
    expires_at TIMESTAMP WITH TIME ZONE NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    confirmed_at TIMESTAMP WITH TIME ZONE,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_bio_import_sessions_uploaded_by ON biometric_import_sessions(uploaded_by);
CREATE INDEX IF NOT EXISTS idx_bio_import_sessions_status ON biometric_import_sessions(status);
CREATE INDEX IF NOT EXISTS idx_bio_import_sessions_processing_status ON biometric_import_sessions(processing_status);

-- -----------------------------------------------------------------------------
-- Table: biometric_import_rows
-- Description: Mirrors attendance_import_rows for punch log import preview.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS biometric_import_rows (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    import_session_id UUID NOT NULL REFERENCES biometric_import_sessions(id) ON DELETE CASCADE,
    row_number INTEGER NOT NULL,
    normalized_data JSONB NOT NULL,
    is_valid BOOLEAN NOT NULL DEFAULT false,
    validation_errors JSONB,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_bio_import_rows_session_id ON biometric_import_rows(import_session_id);
CREATE INDEX IF NOT EXISTS idx_bio_import_rows_is_valid ON biometric_import_rows(is_valid);

-- -----------------------------------------------------------------------------
-- Table: biometric_punch_logs
-- Description: Stores raw punch events from the biometric device/Excel.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS biometric_punch_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    employee_id UUID NOT NULL REFERENCES employees(id) ON DELETE RESTRICT,
    employee_code VARCHAR(50) NOT NULL,
    punch_date DATE NOT NULL,
    punch_time TIME NOT NULL,
    punch_type VARCHAR(10) NOT NULL CHECK (punch_type IN ('IN', 'OUT')),
    device_id VARCHAR(50),
    source VARCHAR(30) NOT NULL DEFAULT 'excel_import',
    -- Link back to the import session that created this punch
    import_session_id UUID REFERENCES biometric_import_sessions(id) ON DELETE SET NULL,
    -- Audit
    created_by UUID REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_punch_logs_employee_date ON biometric_punch_logs(employee_id, punch_date);
CREATE INDEX IF NOT EXISTS idx_punch_logs_import_session ON biometric_punch_logs(import_session_id);

-- -----------------------------------------------------------------------------
-- Table: attendance_policy_settings
-- Description: Stores the business rules used by the processing engine. Loaded at processing time.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS attendance_policy_settings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    -- Work hours policy
    standard_hours_per_day NUMERIC(4,2) NOT NULL DEFAULT 8.0,
    grace_period_minutes INTEGER NOT NULL DEFAULT 15,
    half_day_threshold_hours NUMERIC(4,2) NOT NULL DEFAULT 4.0,
    -- Office hours
    shift_start_time TIME NOT NULL DEFAULT '09:00:00',
    shift_end_time TIME NOT NULL DEFAULT '18:00:00',
    -- OT policy
    ot_rate_multiplier NUMERIC(4,2) NOT NULL DEFAULT 1.5,
    -- Effective from
    effective_from DATE NOT NULL DEFAULT CURRENT_DATE,
    -- Audit
    created_by UUID REFERENCES users(id) ON DELETE SET NULL,
    updated_by UUID REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Insert a default policy
INSERT INTO attendance_policy_settings (
    standard_hours_per_day, grace_period_minutes, half_day_threshold_hours,
    shift_start_time, shift_end_time, ot_rate_multiplier, effective_from
)
SELECT 8.0, 15, 4.0, '09:00:00', '18:00:00', 1.5, '2000-01-01'
WHERE NOT EXISTS (
    SELECT 1 FROM attendance_policy_settings
);

COMMIT;

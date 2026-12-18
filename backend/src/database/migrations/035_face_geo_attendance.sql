-- 035_face_geo_attendance.sql
-- Face Recognition Templates, Branch Geofences, and Geolocation/Face Audit Columns on Attendance

CREATE TABLE IF NOT EXISTS employee_face_templates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id UUID NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
  company_id UUID,
  branch_id UUID,
  descriptor JSONB NOT NULL,
  photo_data TEXT,
  status VARCHAR(20) NOT NULL DEFAULT 'approved',
  enrolled_by UUID,
  consent_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT uq_employee_face_template UNIQUE (employee_id)
);

CREATE INDEX IF NOT EXISTS idx_face_templates_branch ON employee_face_templates(branch_id);
CREATE INDEX IF NOT EXISTS idx_face_templates_company ON employee_face_templates(company_id);

CREATE TABLE IF NOT EXISTS geofences (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID,
  branch_id UUID,
  name VARCHAR(120) NOT NULL,
  latitude NUMERIC(10, 7) NOT NULL,
  longitude NUMERIC(10, 7) NOT NULL,
  radius_m INTEGER NOT NULL DEFAULT 200,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_by UUID,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_geofences_branch ON geofences(branch_id);
CREATE INDEX IF NOT EXISTS idx_geofences_company ON geofences(company_id);

ALTER TABLE attendance ADD COLUMN IF NOT EXISTS check_in_lat NUMERIC(10, 7);
ALTER TABLE attendance ADD COLUMN IF NOT EXISTS check_in_lng NUMERIC(10, 7);
ALTER TABLE attendance ADD COLUMN IF NOT EXISTS check_in_accuracy NUMERIC(10, 2);
ALTER TABLE attendance ADD COLUMN IF NOT EXISTS check_in_distance_m NUMERIC(10, 2);
ALTER TABLE attendance ADD COLUMN IF NOT EXISTS check_in_photo TEXT;
ALTER TABLE attendance ADD COLUMN IF NOT EXISTS check_in_face_score NUMERIC(6, 4);

ALTER TABLE attendance ADD COLUMN IF NOT EXISTS check_out_lat NUMERIC(10, 7);
ALTER TABLE attendance ADD COLUMN IF NOT EXISTS check_out_lng NUMERIC(10, 7);
ALTER TABLE attendance ADD COLUMN IF NOT EXISTS check_out_accuracy NUMERIC(10, 2);
ALTER TABLE attendance ADD COLUMN IF NOT EXISTS check_out_distance_m NUMERIC(10, 2);
ALTER TABLE attendance ADD COLUMN IF NOT EXISTS check_out_photo TEXT;
ALTER TABLE attendance ADD COLUMN IF NOT EXISTS check_out_face_score NUMERIC(6, 4);

ALTER TABLE attendance ADD COLUMN IF NOT EXISTS punch_method VARCHAR(30) DEFAULT 'manual';
ALTER TABLE attendance ADD COLUMN IF NOT EXISTS marked_by UUID;

-- 036_work_locations.sql
-- Work Location Before & After Photo Logs with GPS Location & Exact Indian Standard Time (IST)

CREATE TABLE IF NOT EXISTS work_location_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id UUID NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
  user_id UUID REFERENCES users(id) ON DELETE SET NULL,
  company_id UUID,
  branch_id UUID,
  work_date DATE NOT NULL DEFAULT CURRENT_DATE,
  task_title VARCHAR(255),
  before_photo TEXT,
  before_time VARCHAR(50),
  before_timestamp TIMESTAMP WITH TIME ZONE,
  before_lat NUMERIC(10, 7),
  before_lng NUMERIC(10, 7),
  before_address TEXT,
  before_remarks TEXT,
  after_photo TEXT,
  after_time VARCHAR(50),
  after_timestamp TIMESTAMP WITH TIME ZONE,
  after_lat NUMERIC(10, 7),
  after_lng NUMERIC(10, 7),
  after_address TEXT,
  after_remarks TEXT,
  status VARCHAR(30) NOT NULL DEFAULT 'in_progress',
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_work_loc_employee ON work_location_logs(employee_id);
CREATE INDEX IF NOT EXISTS idx_work_loc_company ON work_location_logs(company_id);
CREATE INDEX IF NOT EXISTS idx_work_loc_branch ON work_location_logs(branch_id);
CREATE INDEX IF NOT EXISTS idx_work_loc_date ON work_location_logs(work_date);

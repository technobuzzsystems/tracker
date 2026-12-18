const { Client } = require('pg');
const c = new Client({ user: 'postgres', host: 'localhost', database: 'payroll_db', password: 'root', port: 5432 });
c.connect().then(() => 
  c.query(`
    -- 1. Create document_templates table
    CREATE TABLE IF NOT EXISTS document_templates (
      id SERIAL PRIMARY KEY,
      name VARCHAR(255) NOT NULL,
      category VARCHAR(255) NOT NULL,
      html_content TEXT NOT NULL,
      header_html TEXT,
      footer_html TEXT,
      is_active BOOLEAN DEFAULT true,
      tenant_id UUID REFERENCES companies(id),
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );
    
    -- 2. Modify employee_documents table
    -- Add columns if they don't exist
    ALTER TABLE employee_documents ADD COLUMN IF NOT EXISTS template_id INTEGER REFERENCES document_templates(id);
    ALTER TABLE employee_documents ADD COLUMN IF NOT EXISTS version INTEGER DEFAULT 1;
    ALTER TABLE employee_documents ADD COLUMN IF NOT EXISTS issue_date DATE;
    ALTER TABLE employee_documents ADD COLUMN IF NOT EXISTS release_date DATE;
    ALTER TABLE employee_documents ADD COLUMN IF NOT EXISTS generated_by UUID REFERENCES users(id);
    
    -- 3. Create document_download_logs table
    CREATE TABLE IF NOT EXISTS document_download_logs (
      id SERIAL PRIMARY KEY,
      document_id INTEGER REFERENCES employee_documents(id) ON DELETE CASCADE,
      employee_id UUID REFERENCES employees(id) ON DELETE CASCADE,
      ip_address VARCHAR(45),
      downloaded_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );
  `)
)
.then(() => console.log('DB Schema Updated Successfully!'))
.catch(console.error)
.finally(() => c.end());

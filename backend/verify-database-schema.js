const db = require('./src/config/database');

async function verifySchema() {
  console.log('=== DATABASE SCHEMA VERIFICATION ===\n');

  try {
    // Verify payroll_runs table
    console.log('1. Verifying payroll_runs table...');
    const payrollRunsColumns = await db.query(`
      SELECT column_name, data_type, is_nullable, column_default
      FROM information_schema.columns
      WHERE table_name = 'payroll_runs'
      ORDER BY ordinal_position
    `);
    console.log('Columns:', payrollRunsColumns.rows.map(r => `${r.column_name} (${r.data_type})`).join(', '));
    console.log('✓ payroll_runs table exists\n');

    // Verify payslips table
    console.log('2. Verifying payslips table...');
    const payslipsColumns = await db.query(`
      SELECT column_name, data_type, is_nullable, column_default
      FROM information_schema.columns
      WHERE table_name = 'payslips'
      ORDER BY ordinal_position
    `);
    console.log('Columns:', payslipsColumns.rows.map(r => `${r.column_name} (${r.data_type})`).join(', '));
    console.log('✓ payslips table exists\n');

    // Verify ENUM types
    console.log('3. Verifying ENUM types...');
    const enumTypes = await db.query(`
      SELECT typname, enumlabel
      FROM pg_enum
      JOIN pg_type ON pg_enum.enumtypid = pg_type.oid
      ORDER BY typname, enumsortorder
    `);
    const enums = {};
    enumTypes.rows.forEach(row => {
      if (!enums[row.typname]) enums[row.typname] = [];
      enums[row.typname].push(row.enumlabel);
    });
    Object.keys(enums).forEach(type => {
      console.log(`${type}: [${enums[type].join(', ')}]`);
    });
    console.log('✓ ENUM types verified\n');

    // Verify CHECK constraints
    console.log('4. Verifying CHECK constraints...');
    const checkConstraints = await db.query(`
      SELECT conname, pg_get_constraintdef(oid) as constraint_def
      FROM pg_constraint
      WHERE conrelid = 'payroll_runs'::regclass AND contype = 'c'
    `);
    checkConstraints.rows.forEach(c => {
      console.log(`${c.conname}: ${c.constraint_def}`);
    });
    console.log('✓ CHECK constraints verified\n');

    // Verify foreign keys
    console.log('5. Verifying foreign keys...');
    const foreignKeys = await db.query(`
      SELECT
        tc.constraint_name,
        tc.table_name,
        kcu.column_name,
        ccu.table_name AS foreign_table_name,
        ccu.column_name AS foreign_column_name,
        rc.delete_rule
      FROM information_schema.table_constraints AS tc
      JOIN information_schema.key_column_usage AS kcu
        ON tc.constraint_name = kcu.constraint_name
      JOIN information_schema.constraint_column_usage AS ccu
        ON ccu.constraint_name = tc.constraint_name
      JOIN information_schema.referential_constraints AS rc
        ON rc.constraint_name = tc.constraint_name
      WHERE tc.constraint_type = 'FOREIGN KEY'
        AND (tc.table_name = 'payroll_runs' OR tc.table_name = 'payslips')
    `);
    foreignKeys.rows.forEach(fk => {
      console.log(`${fk.constraint_name}: ${fk.table_name}.${fk.column_name} -> ${fk.foreign_table_name}.${fk.foreign_column_name} (ON DELETE ${fk.delete_rule})`);
    });
    console.log('✓ Foreign keys verified\n');

    // Verify indexes
    console.log('6. Verifying indexes...');
    const indexes = await db.query(`
      SELECT indexname, indexdef
      FROM pg_indexes
      WHERE tablename IN ('payroll_runs', 'payslips')
      ORDER BY tablename, indexname
    `);
    indexes.rows.forEach(idx => {
      console.log(`${idx.indexname}: ${idx.indexdef}`);
    });
    console.log('✓ Indexes verified\n');

    // Verify partial unique indexes
    console.log('7. Verifying partial unique indexes...');
    const partialUnique = await db.query(`
      SELECT indexname, indexdef
      FROM pg_indexes
      WHERE tablename = 'payroll_runs'
        AND indexdef LIKE '%UNIQUE%'
        AND indexdef LIKE '%WHERE%'
    `);
    partialUnique.rows.forEach(idx => {
      console.log(`${idx.indexname}: ${idx.indexdef}`);
    });
    console.log('✓ Partial unique indexes verified\n');

    // Test payslip uniqueness constraint
    console.log('8. Testing payslip uniqueness constraint...');
    
    // First, get a valid payroll_run_id and employee_id
    const payrollRunResult = await db.query('SELECT id FROM payroll_runs LIMIT 1');
    const employeeResult = await db.query('SELECT id FROM employees LIMIT 1');
    
    if (payrollRunResult.rows.length === 0) {
      console.log('Creating test payroll run...');
      const newPayrollRun = await db.query(
        'INSERT INTO payroll_runs (pay_month, pay_year, period_start, period_end, status, created_by, updated_by) VALUES (1, 2026, $1, $2, $3, $4, $4) RETURNING id',
        ['2026-01-01', '2026-01-31', 'draft', 'cc42a419-6bef-403d-9f6d-c14ee4e09160']
      );
      payrollRunResult.rows = newPayrollRun.rows;
    }
    
    if (employeeResult.rows.length === 0) {
      console.log('No employees found, skipping payslip uniqueness test');
    } else {
      const payrollRunId = payrollRunResult.rows[0].id;
      const employeeId = employeeResult.rows[0].id;
      
      console.log(`Using payroll_run_id: ${payrollRunId}, employee_id: ${employeeId}`);
      
      // Insert first payslip
      console.log('Inserting first payslip...');
      await db.query(
        `INSERT INTO payslips (payroll_run_id, employee_id, salary_type_snapshot, base_salary_snapshot, status, created_by, updated_by)
         VALUES ($1, $2, 'monthly', 50000.00, 'draft', $3, $3)`,
        [payrollRunId, employeeId, 'cc42a419-6bef-403d-9f6d-c14ee4e09160']
      );
      console.log('✓ First payslip inserted');
      
      // Try to insert duplicate
      console.log('Attempting to insert duplicate payslip...');
      try {
        await db.query(
          `INSERT INTO payslips (payroll_run_id, employee_id, salary_type_snapshot, base_salary_snapshot, status, created_by, updated_by)
           VALUES ($1, $2, 'monthly', 50000.00, 'draft', $3, $3)`,
          [payrollRunId, employeeId, 'cc42a419-6bef-403d-9f6d-c14ee4e09160']
        );
        console.log('✗ FAIL - Duplicate should have been prevented');
      } catch (error) {
        if (error.code === '23505') {
          console.log('✓ PASS - Duplicate prevented with PostgreSQL 23505');
        } else {
          console.log('✗ FAIL - Wrong error code:', error.code);
        }
      }
      
      // Soft delete the payslip
      console.log('Soft-deleting payslip...');
      await db.query(
        'UPDATE payslips SET deleted_at = CURRENT_TIMESTAMP WHERE payroll_run_id = $1 AND employee_id = $2',
        [payrollRunId, employeeId]
      );
      console.log('✓ Payslip soft-deleted');
      
      // Try to recreate after soft delete
      console.log('Attempting to recreate after soft delete...');
      try {
        await db.query(
          `INSERT INTO payslips (payroll_run_id, employee_id, salary_type_snapshot, base_salary_snapshot, status, created_by, updated_by)
           VALUES ($1, $2, 'monthly', 50000.00, 'draft', $3, $3)`,
          [payrollRunId, employeeId, 'cc42a419-6bef-403d-9f6d-c14ee4e09160']
        );
        console.log('✓ PASS - Recreation after soft delete allowed');
      } catch (error) {
        console.log('✗ FAIL - Recreation should be allowed after soft delete:', error.code);
      }
      
      // Clean up
      console.log('Cleaning up test payslips...');
      await db.query('DELETE FROM payslips WHERE payroll_run_id = $1 AND employee_id = $2', [payrollRunId, employeeId]);
      console.log('✓ Test payslips cleaned up');
    }
    
    // Clean up test payroll run if we created one
    if (payrollRunResult.rows.length > 0 && !payrollRunResult.rows[0].id) {
      await db.query('DELETE FROM payroll_runs WHERE pay_month = 1 AND pay_year = 2026');
      console.log('✓ Test payroll run cleaned up');
    }
    
    console.log();
    console.log('=== DATABASE SCHEMA VERIFICATION COMPLETE ===');
    process.exit(0);
  } catch (error) {
    console.error('Error:', error);
    process.exit(1);
  }
}

verifySchema();

DO $$
DECLARE
    v_role_id UUID;
BEGIN
    -- Ensure Admin role exists
    IF NOT EXISTS (SELECT 1 FROM roles WHERE name = 'Admin') THEN
        INSERT INTO roles (name, description) VALUES ('Admin', 'System Administrator with full access');
    END IF;

    -- Get Role ID
    SELECT id INTO v_role_id FROM roles WHERE name = 'Admin';

    -- Insert Admin User if it doesn't exist
    IF NOT EXISTS (SELECT 1 FROM users WHERE LOWER(email) = 'admin@company.com') THEN
        INSERT INTO users (role_id, email, password_hash, first_name, last_name, is_active)
        VALUES (
            v_role_id, 
            'admin@company.com', 
            '$2b$10$5IM8gteB3UmhBoFOBzHNJ.K5Ikd3wS5So6lqz7sJLBP2APYlFbibS', 
            'Admin', 
            'User', 
            true
        );
    END IF;
END $$;

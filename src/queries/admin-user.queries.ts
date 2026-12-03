export const FIND_CUSTOMER_USERS_BASE = `
    SELECT
        id,
        email,
        phone,
        first_name,
        last_name,
        status,
        role,
        email_verified,
        phone_verified,
        created_at,
        updated_at
    FROM users
    WHERE role = 'CUSTOMER'
`;

export const COUNT_CUSTOMER_USERS_BASE = `
    SELECT COUNT(*) AS total
    FROM users
    WHERE role = 'CUSTOMER'
`;

export const FIND_CUSTOMER_USER_BY_ID = `
    SELECT
        id,
        email,
        phone,
        first_name,
        last_name,
        status,
        role,
        email_verified,
        phone_verified,
        created_at,
        updated_at
    FROM users
    WHERE id = ?
      AND role = 'CUSTOMER'
    LIMIT 1
`;

export const UPDATE_CUSTOMER_USER_PROFILE = `
    UPDATE users
    SET
        first_name = ?,
        last_name = ?,
        phone_verified = IF(phone <=> ?, phone_verified, 0),
        phone = ?,
        updated_at = CURRENT_TIMESTAMP
    WHERE id = ?
      AND role = 'CUSTOMER'
`;

export const UPDATE_CUSTOMER_USER_STATUS = `
    UPDATE users
    SET
        status = ?,
        updated_at = CURRENT_TIMESTAMP
    WHERE id = ?
      AND role = 'CUSTOMER'
`;

export const DELETE_CUSTOMER_USER = `
    DELETE FROM users
    WHERE id = ?
      AND role = 'CUSTOMER'
`;

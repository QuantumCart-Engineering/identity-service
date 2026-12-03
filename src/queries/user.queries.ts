export const FIND_USER_BY_EMAIL = `
    SELECT
        id,
        email,
        phone,
        status,
        email_verified
    FROM users
    WHERE email = ?
    LIMIT 1
`;

export const FIND_USER_BY_PHONE = `
    SELECT id
    FROM users
    WHERE phone = ?
    LIMIT 1
`;

export const CREATE_USER = `
    INSERT INTO users
    (id, email, phone, password_hash, first_name, last_name, status, email_verified)
    VALUES (?, ?, ?, ?, ?, ?, 'INACTIVE', 0)
`;

export const UPDATE_INACTIVE_REGISTRATION = `
    UPDATE users
    SET
        phone = ?,
        password_hash = ?,
        first_name = ?,
        last_name = ?,
        updated_at = CURRENT_TIMESTAMP
    WHERE id = ?
      AND email = ?
      AND status = 'INACTIVE'
      AND email_verified = 0
`;

export const UPDATE_USER_PROFILE = `
    UPDATE users
    SET
        first_name = ?,
        last_name = ?,
        phone_verified = IF(phone <=> ?, phone_verified, 0),
        phone = ?
    WHERE id = ?
`;

export const FIND_USER_FOR_LOGIN = `
    SELECT
        id,
        email,
        phone,
        password_hash,
        first_name,
        last_name,
        status,
        role,
        email_verified,
        phone_verified
    FROM users
    WHERE email = ?
    LIMIT 1
`;

export const FIND_USER_BY_ID = `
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
    LIMIT 1
`;

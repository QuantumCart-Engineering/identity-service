CREATE TABLE IF NOT EXISTS email_otp_challenges (
    id CHAR(36) NOT NULL,

    user_id CHAR(36) NOT NULL,

    email VARCHAR(255) NOT NULL,

    purpose ENUM(
        'REGISTRATION',
        'EMAIL_CHANGE'
    ) NOT NULL DEFAULT 'REGISTRATION',

    code_hash VARCHAR(255) NOT NULL,

    status ENUM(
        'PENDING',
        'VERIFIED',
        'EXPIRED',
        'LOCKED',
        'SUPERSEDED'
    ) NOT NULL DEFAULT 'PENDING',

    attempts INT UNSIGNED NOT NULL DEFAULT 0,

    max_attempts INT UNSIGNED NOT NULL DEFAULT 5,

    expires_at DATETIME(3) NOT NULL,

    resend_available_at DATETIME(3) NOT NULL,

    verified_at DATETIME(3) NULL,

    consumed_at DATETIME(3) NULL,

    created_at TIMESTAMP(3) NOT NULL
        DEFAULT CURRENT_TIMESTAMP(3),

    updated_at TIMESTAMP(3) NOT NULL
        DEFAULT CURRENT_TIMESTAMP(3)
        ON UPDATE CURRENT_TIMESTAMP(3),

    PRIMARY KEY (id),

    INDEX idx_email_otp_user_lookup (
        user_id,
        email,
        purpose,
        status,
        created_at
    ),

    INDEX idx_email_otp_resend (
        user_id,
        purpose,
        status,
        resend_available_at
    ),

    CONSTRAINT fk_email_otp_user
        FOREIGN KEY (user_id)
        REFERENCES users(id)
        ON DELETE CASCADE
) ENGINE=InnoDB;

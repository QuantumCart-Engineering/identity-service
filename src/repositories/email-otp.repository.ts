import type {
    PoolConnection,
    ResultSetHeader,
    RowDataPacket
} from "mysql2/promise";

import pool from "../config/database";
import type { EmailOtpPurpose } from "../dtos/auth/email-otp.dto";
import { randomUUID } from "crypto";
import { outboxRepository } from "./outbox.repository";

export type EmailOtpStatus =
    | "PENDING"
    | "VERIFIED"
    | "EXPIRED"
    | "LOCKED"
    | "SUPERSEDED";

export interface EmailOtpChallengeRecord {
    id: string;
    userId: string;
    email: string;
    purpose: EmailOtpPurpose;
    codeHash: string;
    status: EmailOtpStatus;
    attempts: number;
    maxAttempts: number;
    expiresAt: Date;
    resendAvailableAt: Date;
}

interface EmailOtpRow extends RowDataPacket {
    id: string;
    user_id: string;
    email: string;
    purpose: EmailOtpPurpose;
    code_hash: string;
    status: EmailOtpStatus;
    attempts: number;
    max_attempts: number;
    expires_at: Date;
    resend_available_at: Date;
}

const SUPERSEDE_PENDING_OTPS = `
    UPDATE email_otp_challenges
    SET status = 'SUPERSEDED'
    WHERE user_id = ?
      AND status = 'PENDING'
`;

const INSERT_EMAIL_OTP = `
    INSERT INTO email_otp_challenges (
        id,
        user_id,
        email,
        purpose,
        code_hash,
        status,
        attempts,
        max_attempts,
        expires_at,
        resend_available_at
    )
    VALUES (?, ?, ?, ?, ?, 'PENDING', 0, ?, ?, ?)
`;

const FIND_LATEST_PENDING_OTP = `
    SELECT
        id,
        user_id,
        email,
        purpose,
        code_hash,
        status,
        attempts,
        max_attempts,
        expires_at,
        resend_available_at
    FROM email_otp_challenges
    WHERE user_id = ?
      AND email = ?
      AND purpose = ?
      AND status = 'PENDING'
    ORDER BY created_at DESC
    LIMIT 1
`;

const FIND_CHALLENGE_FOR_UPDATE = `
    SELECT
        id,
        user_id,
        email,
        purpose,
        code_hash,
        status,
        attempts,
        max_attempts,
        expires_at,
        resend_available_at
    FROM email_otp_challenges
    WHERE id = ?
      AND user_id = ?
      AND email = ?
      AND purpose = ?
      AND status = 'PENDING'
    FOR UPDATE
`;

const FIND_OTP_BY_ID = `
    SELECT
        id,
        user_id,
        email,
        purpose,
        code_hash,
        status,
        attempts,
        max_attempts,
        expires_at,
        resend_available_at
    FROM email_otp_challenges
    WHERE id = ?
    LIMIT 1
`;

const RECORD_FAILED_ATTEMPT = `
    UPDATE email_otp_challenges
    SET
        attempts = attempts + 1,
        status = IF(
            attempts + 1 >= max_attempts,
            'LOCKED',
            status
        )
    WHERE id = ?
      AND status = 'PENDING'
`;

const EXPIRE_OTP = `
    UPDATE email_otp_challenges
    SET status = 'EXPIRED'
    WHERE id = ?
      AND status = 'PENDING'
`;

const LOCK_OTP = `
    UPDATE email_otp_challenges
    SET status = 'LOCKED'
    WHERE id = ?
      AND status = 'PENDING'
`;

const VERIFY_OTP = `
    UPDATE email_otp_challenges
    SET
        status = 'VERIFIED',
        verified_at = ?,
        consumed_at = ?
    WHERE id = ?
      AND user_id = ?
      AND email = ?
      AND purpose = ?
      AND status = 'PENDING'
`;

const ACTIVATE_REGISTERED_USER = `
    UPDATE users
    SET
        email_verified = 1,
        status = 'ACTIVE'
    WHERE id = ?
      AND email = ?
      AND status = 'INACTIVE'
`;

const UPDATE_VERIFIED_EMAIL = `
    UPDATE users
    SET
        email = ?,
        email_verified = 1
    WHERE id = ?
`;

const mapRow = (
    row: EmailOtpRow
): EmailOtpChallengeRecord => ({
    id: row.id,
    userId: row.user_id,
    email: row.email,
    purpose: row.purpose,
    codeHash: row.code_hash,
    status: row.status,
    attempts: row.attempts,
    maxAttempts: row.max_attempts,
    expiresAt: new Date(row.expires_at),
    resendAvailableAt: new Date(row.resend_available_at)
});

const rollbackQuietly = async (
    connection: PoolConnection
): Promise<void> => {
    try {
        await connection.rollback();
    } catch {
        // Preserve the original error.
    }
};

export const findLatestPendingEmailOtp = async (
    userId: string,
    email: string,
    purpose: EmailOtpPurpose
): Promise<EmailOtpChallengeRecord | null> => {
    const [rows] = await pool.execute<EmailOtpRow[]>(
        FIND_LATEST_PENDING_OTP,
        [userId, email, purpose]
    );

    return rows.length === 0 ? null : mapRow(rows[0]);
};

export const createEmailOtpChallenge = async (
    challenge: EmailOtpChallengeRecord
): Promise<void> => {
    const connection = await pool.getConnection();

    try {
        await connection.beginTransaction();

        await connection.execute(
            SUPERSEDE_PENDING_OTPS,
            [challenge.userId]
        );

        await connection.execute<ResultSetHeader>(
            INSERT_EMAIL_OTP,
            [
                challenge.id,
                challenge.userId,
                challenge.email,
                challenge.purpose,
                challenge.codeHash,
                challenge.maxAttempts,
                challenge.expiresAt,
                challenge.resendAvailableAt
            ]
        );

        await connection.commit();
    } catch (error) {
        await rollbackQuietly(connection);
        throw error;
    } finally {
        connection.release();
    }
};

export const invalidatePendingEmailOtps = async (
    userId: string
): Promise<void> => {
    await pool.execute(SUPERSEDE_PENDING_OTPS, [userId]);
};

export const markEmailOtpExpired = async (
    id: string
): Promise<void> => {
    await pool.execute(EXPIRE_OTP, [id]);
};

export const markEmailOtpLocked = async (
    id: string
): Promise<void> => {
    await pool.execute(LOCK_OTP, [id]);
};

export const incrementFailedEmailOtpAttempt = async (
    id: string
): Promise<EmailOtpChallengeRecord | null> => {
    await pool.execute(RECORD_FAILED_ATTEMPT, [id]);

    const [rows] = await pool.execute<EmailOtpRow[]>(
        FIND_OTP_BY_ID,
        [id]
    );

    return rows.length === 0 ? null : mapRow(rows[0]);
};

export type ConsumeEmailOtpResult =
    | "verified"
    | "not_found"
    | "expired"
    | "locked"
    | "email_taken"
    | "account_inactive";

export const consumeEmailOtp = async (
    userId: string,
    challengeId: string,
    email: string,
    purpose: EmailOtpPurpose
): Promise<ConsumeEmailOtpResult> => {
    const connection = await pool.getConnection();

    try {
        await connection.beginTransaction();

        const [rows] = await connection.execute<
            EmailOtpRow[]
        >(
            FIND_CHALLENGE_FOR_UPDATE,
            [challengeId, userId, email, purpose]
        );

        if (rows.length === 0) {
            await connection.rollback();
            return "not_found";
        }

        const challenge = mapRow(rows[0]);
        const now = new Date();

        if (challenge.expiresAt <= now) {
            await connection.execute(EXPIRE_OTP, [
                challenge.id
            ]);
            await connection.commit();
            return "expired";
        }

        if (challenge.attempts >= challenge.maxAttempts) {
            await connection.execute(LOCK_OTP, [
                challenge.id
            ]);
            await connection.commit();
            return "locked";
        }

        if (purpose === "REGISTRATION") {
            const [activated] =
                await connection.execute<ResultSetHeader>(
                    ACTIVATE_REGISTERED_USER,
                    [userId, email]
                );

            if (activated.affectedRows === 0) {
                await connection.rollback();
                return "account_inactive";
            }

            const [userRows] = await connection.execute<
                Array<RowDataPacket & { first_name: string }>
            >(
                "SELECT first_name FROM users WHERE id = ? LIMIT 1",
                [userId]
            );
            if (!userRows[0]) {
                throw new Error("Verified user profile could not be loaded");
            }

            await outboxRepository.create(connection, {
                id: randomUUID(),
                eventType: "UserEmailVerified",
                aggregateType: "user",
                aggregateId: userId,
                payload: {
                    userId,
                    recipientEmail: email,
                    recipientName: userRows[0].first_name
                }
            });
        } else {
            try {
                await connection.execute<ResultSetHeader>(
                    UPDATE_VERIFIED_EMAIL,
                    [email, userId]
                );
            } catch (error) {
                const code = (error as { code?: string }).code;

                if (code === "ER_DUP_ENTRY") {
                    await connection.rollback();
                    return "email_taken";
                }

                throw error;
            }
        }

        const [verified] = await connection.execute<
            ResultSetHeader
        >(
            VERIFY_OTP,
            [
                now,
                now,
                challenge.id,
                userId,
                email,
                purpose
            ]
        );

        if (verified.affectedRows === 0) {
            await connection.rollback();
            return "not_found";
        }

        await connection.commit();
        return "verified";
    } catch (error) {
        await rollbackQuietly(connection);
        throw error;
    } finally {
        connection.release();
    }
};

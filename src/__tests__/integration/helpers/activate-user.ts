import pool from "../../../config/database";

export const activateUser = async (
    email: string
): Promise<void> => {
    await pool.execute(
        `
        UPDATE users
        SET status = 'ACTIVE', email_verified = 1
        WHERE email = ?
        `,
        [email]
    );
};

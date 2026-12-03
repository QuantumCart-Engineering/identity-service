import request from "supertest";
import { randomUUID } from "crypto";

import app from "../../../app";
import pool from "../../../config/database";
import { activateUser } from "../helpers/activate-user";
import { deliverEmailOtp } from "../../../services/email-otp-delivery.service";
import { authRateLimiter } from "../../../middlewares/rate-limit.middleware";

jest.mock("../../../services/email-otp-delivery.service", () => ({
    deliverEmailOtp: jest
        .fn()
        .mockResolvedValue(undefined)
}));

const mockedDeliverEmailOtp =
    deliverEmailOtp as jest.MockedFunction<
        typeof deliverEmailOtp
    >;

const userIds: string[] = [];

const resetAuthRateLimit = (): void => {
    const limiter = authRateLimiter as unknown as {
        resetKey?: (key: string) => void;
    };

    for (const key of [
        "::ffff:127.0.0.1",
        "127.0.0.1",
        "::1"
    ]) {
        limiter.resetKey?.(key);
    }
};

const registerPendingUser = async (
    label: string
): Promise<{
    id: string;
    email: string;
    password: string;
}> => {
    const email = `api-email-otp-${label}-${randomUUID()}@example.com`;
    const password = "Password@123";

    const response = await request(app)
        .post("/api/v1/auth/register")
        .send({
            email,
            password,
            firstName: "Email",
            lastName: "Otp"
        })
        .expect(201);

    userIds.push(response.body.data.id);

    return {
        id: response.body.data.id,
        email,
        password
    };
};

const latestOtpCode = (): string => {
    const latestCall =
        mockedDeliverEmailOtp.mock.calls.at(-1);

    expect(latestCall).toBeDefined();

    const code = latestCall![1];

    expect(code).toMatch(/^\d{6}$/);

    return code;
};

const wrongCode = (code: string): string => {
    return code === "000000" ? "111111" : "000000";
};

afterEach(async () => {
    while (userIds.length > 0) {
        const userId = userIds.pop()!;

        await pool.execute(
            "DELETE FROM refresh_tokens WHERE user_id = ?",
            [userId]
        );

        await pool.execute(
            "DELETE FROM users WHERE id = ?",
            [userId]
        );
    }
});

describe("Email OTP integration", () => {
    beforeEach(() => {
        resetAuthRateLimit();
    });

    it("should activate a pending registration with a verified OTP", async () => {
        const user = await registerPendingUser("register");

        const requestResponse = await request(app)
            .post(
                "/api/v1/auth/email-otp/registration/request"
            )
            .send({
                email: user.email.toUpperCase()
            })
            .expect(200);

        expect(requestResponse.body).toMatchObject({
            success: true,
            message:
                "Verification code sent successfully",
            data: {
                email: user.email,
                purpose: "REGISTRATION",
                expiresInSeconds: 300,
                resendAfterSeconds: 60
            }
        });

        expect(
            JSON.stringify(requestResponse.body)
        ).not.toContain(latestOtpCode());

        const code = latestOtpCode();

        expect(mockedDeliverEmailOtp).toHaveBeenCalledWith(
            user.email,
            code,
            "REGISTRATION"
        );

        await request(app)
            .post(
                "/api/v1/auth/email-otp/registration/request"
            )
            .send({
                email: user.email
            })
            .expect(429);

        await request(app)
            .post(
                "/api/v1/auth/email-otp/registration/verify"
            )
            .send({
                email: user.email,
                code: wrongCode(code)
            })
            .expect(400);

        const [attemptRows] = await pool.execute(
            `
            SELECT attempts, status
            FROM email_otp_challenges
            WHERE user_id = ?
            `,
            [user.id]
        );

        expect(attemptRows).toMatchObject([
            {
                attempts: 1,
                status: "PENDING"
            }
        ]);

        const verifyResponse = await request(app)
            .post(
                "/api/v1/auth/email-otp/registration/verify"
            )
            .send({
                email: user.email,
                code
            })
            .expect(200);

        expect(verifyResponse.body).toMatchObject({
            success: true,
            message: "Email verified successfully",
            data: {
                email: user.email,
                emailVerified: true,
                purpose: "REGISTRATION"
            }
        });

        const [userRows] = await pool.execute(
            `
            SELECT status, email_verified
            FROM users
            WHERE id = ?
            `,
            [user.id]
        );

        expect(userRows).toMatchObject([
            {
                status: "ACTIVE",
                email_verified: 1
            }
        ]);

        const [challengeRows] = await pool.execute(
            `
            SELECT status, verified_at, consumed_at
            FROM email_otp_challenges
            WHERE user_id = ?
            `,
            [user.id]
        );

        expect(challengeRows).toMatchObject([
            {
                status: "VERIFIED",
                verified_at: expect.any(Date),
                consumed_at: expect.any(Date)
            }
        ]);

        const replayResponse = await request(app)
            .post(
                "/api/v1/auth/email-otp/registration/verify"
            )
            .send({
                email: user.email,
                code
            })
            .expect(400);

        expect(replayResponse.body).toMatchObject({
            success: false,
            code: "EMAIL_OTP_EXPIRED"
        });

        await request(app)
            .post("/api/v1/auth/login")
            .send({
                email: user.email,
                password: user.password
            })
            .expect(200);
    });

    it("should invalidate an old OTP when registration restarts with the same email", async () => {
        const user = await registerPendingUser("restart");

        await request(app)
            .post(
                "/api/v1/auth/email-otp/registration/request"
            )
            .send({
                email: user.email
            })
            .expect(200);

        const oldCode = latestOtpCode();

        await request(app)
            .post("/api/v1/auth/register")
            .send({
                email: user.email,
                password: "NewPassword@123",
                firstName: "Restarted",
                lastName: "User"
            })
            .expect(201);

        const [challengeRows] = await pool.execute(
            `
            SELECT status
            FROM email_otp_challenges
            WHERE user_id = ?
            `,
            [user.id]
        );

        expect(challengeRows).toMatchObject([
            {
                status: "SUPERSEDED"
            }
        ]);

        await request(app)
            .post(
                "/api/v1/auth/email-otp/registration/request"
            )
            .send({
                email: user.email
            })
            .expect(200);

        const freshCode = latestOtpCode();

        await request(app)
            .post(
                "/api/v1/auth/email-otp/registration/verify"
            )
            .send({
                email: user.email,
                code: oldCode
            })
            .expect(400);

        await request(app)
            .post(
                "/api/v1/auth/email-otp/registration/verify"
            )
            .send({
                email: user.email,
                code: freshCode
            })
            .expect(200);
    });

    it("should issue a fresh OTP after valid login credentials for an unverified account", async () => {
        const user = await registerPendingUser(
            "login-unverified"
        );

        const loginResponse = await request(app)
            .post("/api/v1/auth/login")
            .send({
                email: user.email.toUpperCase(),
                password: user.password
            })
            .expect(200);

        expect(loginResponse.body.data).toMatchObject({
            verificationRequired: true,
            email: user.email,
            purpose: "REGISTRATION",
            expiresInSeconds: 300,
            resendAfterSeconds: 60
        });

        expect(loginResponse.body.data).not.toHaveProperty(
            "accessToken"
        );

        expect(
            JSON.stringify(loginResponse.body)
        ).not.toContain(latestOtpCode());

        const code = latestOtpCode();

        await request(app)
            .post(
                "/api/v1/auth/email-otp/registration/verify"
            )
            .send({
                email: user.email,
                code
            })
            .expect(200);

        await request(app)
            .post("/api/v1/auth/login")
            .send({
                email: user.email,
                password: user.password
            })
            .expect(200);
    });

    it("should not send an OTP when login credentials are invalid", async () => {
        const user = await registerPendingUser(
            "login-invalid"
        );

        const deliveriesBefore =
            mockedDeliverEmailOtp.mock.calls.length;

        const response = await request(app)
            .post("/api/v1/auth/login")
            .send({
                email: user.email,
                password: "WrongPassword@123"
            })
            .expect(401);

        expect(response.body).toMatchObject({
            success: false,
            message: "Invalid email or password"
        });

        expect(
            mockedDeliverEmailOtp.mock.calls.length
        ).toBe(deliveriesBefore);
    });

    it("should update an authenticated user's email after verification", async () => {
        const user = await registerPendingUser("change");
        const newEmail = `api-email-otp-new-${randomUUID()}@example.com`;

        await activateUser(user.email);

        const loginResponse = await request(app)
            .post("/api/v1/auth/login")
            .send({
                email: user.email,
                password: user.password
            })
            .expect(200);

        const accessToken =
            loginResponse.body.data.accessToken;

        await request(app)
            .post(
                "/api/v1/auth/email-otp/change/request"
            )
            .set(
                "Authorization",
                `Bearer ${accessToken}`
            )
            .send({
                email: newEmail
            })
            .expect(200);

        const code = latestOtpCode();

        await request(app)
            .post(
                "/api/v1/auth/email-otp/change/request"
            )
            .set(
                "Authorization",
                `Bearer ${accessToken}`
            )
            .send({
                email: user.email
            })
            .expect(409);

        const verifyResponse = await request(app)
            .post(
                "/api/v1/auth/email-otp/change/verify"
            )
            .set(
                "Authorization",
                `Bearer ${accessToken}`
            )
            .send({
                email: newEmail,
                code
            })
            .expect(200);

        expect(verifyResponse.body).toMatchObject({
            success: true,
            message: "Email updated successfully",
            data: {
                email: newEmail,
                emailVerified: true,
                purpose: "EMAIL_CHANGE"
            }
        });

        await request(app)
            .post("/api/v1/auth/login")
            .send({
                email: newEmail,
                password: user.password
            })
            .expect(200);

        await request(app)
            .post("/api/v1/auth/login")
            .send({
                email: user.email,
                password: user.password
            })
            .expect(401);
    });

    it("should return a generic response for an unknown registration email", async () => {
        const email = `api-email-otp-unknown-${randomUUID()}@example.com`;

        const response = await request(app)
            .post(
                "/api/v1/auth/email-otp/registration/request"
            )
            .send({
                email
            })
            .expect(200);

        expect(response.body.data).toMatchObject({
            email,
            purpose: "REGISTRATION"
        });

        expect(mockedDeliverEmailOtp).not.toHaveBeenCalled();
    });
});

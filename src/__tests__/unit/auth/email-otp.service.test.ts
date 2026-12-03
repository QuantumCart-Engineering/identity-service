import bcrypt from "bcrypt";

import {
    issueRegistrationOtpForUnverifiedUser,
    requestEmailChangeOtp,
    requestRegistrationEmailOtp,
    verifyEmailChangeOtp,
    verifyRegistrationEmailOtp
} from "../../../services/email-otp.service";

import {
    findUserByEmail,
    findUserById
} from "../../../repositories/user.repository";

import {
    consumeEmailOtp,
    createEmailOtpChallenge,
    findLatestPendingEmailOtp,
    incrementFailedEmailOtpAttempt,
    markEmailOtpExpired,
    markEmailOtpLocked
} from "../../../repositories/email-otp.repository";

import { deliverEmailOtp } from "../../../services/email-otp-delivery.service";

import type { EmailOtpChallengeRecord } from "../../../repositories/email-otp.repository";

jest.mock("bcrypt");

jest.mock("../../../repositories/user.repository", () => ({
    findUserByEmail: jest.fn(),
    findUserById: jest.fn()
}));

jest.mock(
    "../../../repositories/email-otp.repository",
    () => ({
        consumeEmailOtp: jest.fn(),
        createEmailOtpChallenge: jest.fn(),
        findLatestPendingEmailOtp: jest.fn(),
        incrementFailedEmailOtpAttempt: jest.fn(),
        invalidatePendingEmailOtps: jest.fn(),
        markEmailOtpExpired: jest.fn(),
        markEmailOtpLocked: jest.fn()
    })
);

jest.mock(
    "../../../services/email-otp-delivery.service",
    () => ({
        deliverEmailOtp: jest
            .fn()
            .mockResolvedValue(undefined)
    })
);

const mockedBcryptHash =
    bcrypt.hash as jest.MockedFunction<typeof bcrypt.hash>;
const mockedBcryptCompare =
    bcrypt.compare as jest.MockedFunction<
        typeof bcrypt.compare
    >;

const mockedFindUserByEmail =
    findUserByEmail as jest.MockedFunction<
        typeof findUserByEmail
    >;

const mockedFindUserById =
    findUserById as jest.MockedFunction<
        typeof findUserById
    >;

const mockedConsumeEmailOtp =
    consumeEmailOtp as jest.MockedFunction<
        typeof consumeEmailOtp
    >;

const mockedCreateEmailOtpChallenge =
    createEmailOtpChallenge as jest.MockedFunction<
        typeof createEmailOtpChallenge
    >;

const mockedFindLatestPendingEmailOtp =
    findLatestPendingEmailOtp as jest.MockedFunction<
        typeof findLatestPendingEmailOtp
    >;

const mockedIncrementFailedEmailOtpAttempt =
    incrementFailedEmailOtpAttempt as jest.MockedFunction<
        typeof incrementFailedEmailOtpAttempt
    >;

const mockedMarkEmailOtpExpired =
    markEmailOtpExpired as jest.MockedFunction<
        typeof markEmailOtpExpired
    >;

const mockedMarkEmailOtpLocked =
    markEmailOtpLocked as jest.MockedFunction<
        typeof markEmailOtpLocked
    >;

const mockedDeliverEmailOtp =
    deliverEmailOtp as jest.MockedFunction<
        typeof deliverEmailOtp
    >;

const buildLookupUser = (
    overrides: Record<string, unknown> = {}
) =>
    ({
        id: "user-123",
        email: "test@example.com",
        phone: null,
        status: "INACTIVE",
        email_verified: false,
        ...overrides
    }) as never;

const buildProfileUser = (
    overrides: Record<string, unknown> = {}
) =>
    ({
        id: "user-123",
        email: "test@example.com",
        phone: null,
        first_name: "Test",
        last_name: "User",
        status: "ACTIVE",
        role: "CUSTOMER",
        email_verified: 1,
        phone_verified: 0,
        ...overrides
    }) as never;

const buildChallenge = (
    overrides: Partial<EmailOtpChallengeRecord> = {}
): EmailOtpChallengeRecord => ({
    id: "challenge-123",
    userId: "user-123",
    email: "test@example.com",
    purpose: "REGISTRATION",
    codeHash: "hashed-code",
    status: "PENDING",
    attempts: 0,
    maxAttempts: 5,
    expiresAt: new Date(Date.now() + 60_000),
    resendAvailableAt: new Date(Date.now() - 1_000),
    ...overrides
});

describe("email OTP service", () => {
    beforeEach(() => {
        jest.clearAllMocks();

        mockedBcryptHash.mockResolvedValue(
            "hashed-code" as never
        );

        mockedBcryptCompare.mockResolvedValue(
            true as never
        );

        mockedDeliverEmailOtp.mockResolvedValue(
            undefined
        );

        mockedFindLatestPendingEmailOtp.mockResolvedValue(
            null
        );

        mockedCreateEmailOtpChallenge.mockResolvedValue(
            undefined
        );
    });

    describe("requestRegistrationEmailOtp", () => {
        it("should return a generic response for an unknown email", async () => {
            mockedFindUserByEmail.mockResolvedValue([]);

            const result =
                await requestRegistrationEmailOtp({
                    email: " Unknown@Example.com "
                });

            expect(result).toMatchObject({
                email: "unknown@example.com",
                purpose: "REGISTRATION",
                expiresInSeconds: 300,
                resendAfterSeconds: 60
            });

            expect(
                mockedDeliverEmailOtp
            ).not.toHaveBeenCalled();
        });

        it("should hide active accounts behind the generic response", async () => {
            mockedFindUserByEmail.mockResolvedValue([
                buildLookupUser({
                    status: "ACTIVE",
                    email_verified: true
                })
            ]);

            const result =
                await requestRegistrationEmailOtp({
                    email: "test@example.com"
                });

            expect(result.purpose).toBe("REGISTRATION");

            expect(
                mockedDeliverEmailOtp
            ).not.toHaveBeenCalled();
        });

        it("should issue an OTP for an inactive unverified account", async () => {
            mockedFindUserByEmail.mockResolvedValue([
                buildLookupUser()
            ]);

            await requestRegistrationEmailOtp({
                email: " Test@Example.com "
            });

            expect(
                mockedDeliverEmailOtp
            ).toHaveBeenCalledTimes(1);

            const email =
                mockedDeliverEmailOtp.mock.calls[0][0];
            const code =
                mockedDeliverEmailOtp.mock.calls[0][1];
            const purpose =
                mockedDeliverEmailOtp.mock.calls[0][2];

            expect(email).toBe("test@example.com");
            expect(code).toMatch(/^\d{6}$/);
            expect(purpose).toBe("REGISTRATION");

            expect(
                mockedBcryptHash
            ).toHaveBeenCalledWith(code, 10);

            expect(
                mockedCreateEmailOtpChallenge
            ).toHaveBeenCalledWith(
                expect.objectContaining({
                    userId: "user-123",
                    email: "test@example.com",
                    purpose: "REGISTRATION",
                    codeHash: "hashed-code",
                    status: "PENDING",
                    attempts: 0,
                    maxAttempts: 5
                })
            );
        });

        it("should enforce the resend cooldown", async () => {
            mockedFindUserByEmail.mockResolvedValue([
                buildLookupUser()
            ]);

            mockedFindLatestPendingEmailOtp.mockResolvedValue(
                buildChallenge({
                    resendAvailableAt: new Date(
                        Date.now() + 60_000
                    )
                })
            );

            await expect(
                requestRegistrationEmailOtp({
                    email: "test@example.com"
                })
            ).rejects.toThrow(
                "Please wait before requesting another OTP"
            );

            expect(
                mockedDeliverEmailOtp
            ).not.toHaveBeenCalled();
        });

        it("should validate the request before looking up the user", async () => {
            await expect(
                requestRegistrationEmailOtp({
                    email: "invalid"
                })
            ).rejects.toThrow("Invalid email format");

            expect(
                mockedFindUserByEmail
            ).not.toHaveBeenCalled();
        });
    });

    describe("issueRegistrationOtpForUnverifiedUser", () => {
        it("should bypass the cooldown and replace the pending challenge", async () => {
            mockedFindLatestPendingEmailOtp.mockResolvedValue(
                buildChallenge({
                    resendAvailableAt: new Date(
                        Date.now() + 60_000
                    )
                })
            );

            const result =
                await issueRegistrationOtpForUnverifiedUser(
                    "user-123",
                    "test@example.com"
                );

            expect(result).toMatchObject({
                email: "test@example.com",
                purpose: "REGISTRATION",
                expiresInSeconds: 300,
                resendAfterSeconds: 60,
                verificationRequired: true
            });

            expect(mockedDeliverEmailOtp)
                .toHaveBeenCalledTimes(1);

            expect(mockedCreateEmailOtpChallenge)
                .toHaveBeenCalledWith(
                    expect.objectContaining({
                        userId: "user-123",
                        email: "test@example.com",
                        purpose: "REGISTRATION",
                        status: "PENDING"
                    })
                );
        });
    });

    describe("verifyRegistrationEmailOtp", () => {
        it("should activate the registration after a valid code", async () => {
            mockedFindUserByEmail.mockResolvedValue([
                buildLookupUser()
            ]);

            mockedFindLatestPendingEmailOtp.mockResolvedValue(
                buildChallenge()
            );

            mockedConsumeEmailOtp.mockResolvedValue(
                "verified"
            );

            const result =
                await verifyRegistrationEmailOtp({
                    email: " Test@Example.com ",
                    code: " 123456 "
                });

            expect(result).toEqual({
                email: "test@example.com",
                emailVerified: true,
                purpose: "REGISTRATION"
            });

            expect(mockedBcryptCompare).toHaveBeenCalledWith(
                "123456",
                "hashed-code"
            );

            expect(
                mockedConsumeEmailOtp
            ).toHaveBeenCalledWith(
                "user-123",
                "challenge-123",
                "test@example.com",
                "REGISTRATION"
            );
        });

        it("should reject an unknown email", async () => {
            mockedFindUserByEmail.mockResolvedValue([]);

            await expect(
                verifyRegistrationEmailOtp({
                    email: "unknown@example.com",
                    code: "123456"
                })
            ).rejects.toThrow(
                "OTP has expired or is no longer valid. Request a new code"
            );
        });

        it("should reject when no pending challenge exists", async () => {
            mockedFindUserByEmail.mockResolvedValue([
                buildLookupUser()
            ]);

            await expect(
                verifyRegistrationEmailOtp({
                    email: "test@example.com",
                    code: "123456"
                })
            ).rejects.toMatchObject({
                message:
                    "OTP has expired or is no longer valid. Request a new code",
                code: "EMAIL_OTP_EXPIRED"
            });
        });

        it("should expire an outdated challenge", async () => {
            mockedFindUserByEmail.mockResolvedValue([
                buildLookupUser()
            ]);

            mockedFindLatestPendingEmailOtp.mockResolvedValue(
                buildChallenge({
                    expiresAt: new Date(Date.now() - 1)
                })
            );

            await expect(
                verifyRegistrationEmailOtp({
                    email: "test@example.com",
                    code: "123456"
                })
            ).rejects.toMatchObject({
                message: "OTP has expired. Request a new code",
                code: "EMAIL_OTP_EXPIRED"
            });

            expect(mockedMarkEmailOtpExpired).toHaveBeenCalledWith(
                "challenge-123"
            );
        });

        it("should lock a challenge that has exhausted attempts", async () => {
            mockedFindUserByEmail.mockResolvedValue([
                buildLookupUser()
            ]);

            mockedFindLatestPendingEmailOtp.mockResolvedValue(
                buildChallenge({
                    attempts: 5
                })
            );

            await expect(
                verifyRegistrationEmailOtp({
                    email: "test@example.com",
                    code: "123456"
                })
            ).rejects.toThrow(
                "Too many incorrect attempts. Request a new code"
            );

            expect(mockedMarkEmailOtpLocked).toHaveBeenCalledWith(
                "challenge-123"
            );
        });

        it("should increment a failed attempt for an incorrect code", async () => {
            mockedFindUserByEmail.mockResolvedValue([
                buildLookupUser()
            ]);

            mockedFindLatestPendingEmailOtp.mockResolvedValue(
                buildChallenge()
            );

            mockedBcryptCompare.mockResolvedValue(
                false as never
            );

            mockedIncrementFailedEmailOtpAttempt.mockResolvedValue(
                buildChallenge({
                    attempts: 1
                })
            );

            await expect(
                verifyRegistrationEmailOtp({
                    email: "test@example.com",
                    code: "000000"
                })
            ).rejects.toThrow(
                "Incorrect OTP. Please try again"
            );

            expect(
                mockedIncrementFailedEmailOtpAttempt
            ).toHaveBeenCalledWith("challenge-123");

            expect(
                mockedConsumeEmailOtp
            ).not.toHaveBeenCalled();
        });

        it("should report a lockout when the failed attempt reaches the limit", async () => {
            mockedFindUserByEmail.mockResolvedValue([
                buildLookupUser()
            ]);

            mockedFindLatestPendingEmailOtp.mockResolvedValue(
                buildChallenge()
            );

            mockedBcryptCompare.mockResolvedValue(
                false as never
            );

            mockedIncrementFailedEmailOtpAttempt.mockResolvedValue(
                buildChallenge({
                    attempts: 5,
                    status: "LOCKED"
                })
            );

            await expect(
                verifyRegistrationEmailOtp({
                    email: "test@example.com",
                    code: "000000"
                })
            ).rejects.toThrow(
                "Too many incorrect attempts. Request a new code"
            );
        });

        it.each([
            ["expired", "OTP has expired. Request a new code"],
            [
                "locked",
                "Too many incorrect attempts. Request a new code"
            ],
            [
                "not_found",
                "OTP has expired or is no longer valid. Request a new code"
            ]
        ])(
            "should map a concurrent %s result",
            async (consumeResult, message) => {
                mockedFindUserByEmail.mockResolvedValue([
                    buildLookupUser()
                ]);

                mockedFindLatestPendingEmailOtp.mockResolvedValue(
                    buildChallenge()
                );

                mockedConsumeEmailOtp.mockResolvedValue(
                    consumeResult as never
                );

                await expect(
                    verifyRegistrationEmailOtp({
                        email: "test@example.com",
                        code: "123456"
                    })
                ).rejects.toThrow(message);
            }
        );

        it("should reject an account that could not be activated", async () => {
            mockedFindUserByEmail.mockResolvedValue([
                buildLookupUser()
            ]);

            mockedFindLatestPendingEmailOtp.mockResolvedValue(
                buildChallenge()
            );

            mockedConsumeEmailOtp.mockResolvedValue(
                "account_inactive"
            );

            await expect(
                verifyRegistrationEmailOtp({
                    email: "test@example.com",
                    code: "123456"
                })
            ).rejects.toThrow(
                "User account is not active"
            );
        });
    });

    describe("requestEmailChangeOtp", () => {
        it("should reject an inactive user", async () => {
            mockedFindUserById.mockResolvedValue([
                buildProfileUser({
                    status: "INACTIVE"
                })
            ]);

            await expect(
                requestEmailChangeOtp("user-123", {
                    email: "new@example.com"
                })
            ).rejects.toThrow(
                "User account is not active"
            );
        });

        it("should reject a missing user", async () => {
            mockedFindUserById.mockResolvedValue([]);

            await expect(
                requestEmailChangeOtp("user-123", {
                    email: "new@example.com"
                })
            ).rejects.toThrow("User not found");
        });

        it("should reject the current verified email", async () => {
            mockedFindUserById.mockResolvedValue([
                buildProfileUser()
            ]);

            await expect(
                requestEmailChangeOtp("user-123", {
                    email: "test@example.com"
                })
            ).rejects.toThrow(
                "Email is already verified"
            );
        });

        it("should reject an email owned by another account", async () => {
            mockedFindUserById.mockResolvedValue([
                buildProfileUser()
            ]);

            mockedFindUserByEmail.mockResolvedValue([
                buildLookupUser({
                    id: "other-user",
                    email: "new@example.com"
                })
            ]);

            await expect(
                requestEmailChangeOtp("user-123", {
                    email: "new@example.com"
                })
            ).rejects.toThrow(
                "Email is already registered"
            );

            expect(
                mockedDeliverEmailOtp
            ).not.toHaveBeenCalled();
        });

        it("should issue an email change OTP for a new email", async () => {
            mockedFindUserById.mockResolvedValue([
                buildProfileUser()
            ]);

            mockedFindUserByEmail.mockResolvedValue([]);

            const result = await requestEmailChangeOtp(
                "user-123",
                {
                    email: " New@Example.com "
                }
            );

            expect(result).toMatchObject({
                email: "new@example.com",
                purpose: "EMAIL_CHANGE"
            });

            const code =
                mockedDeliverEmailOtp.mock.calls[0][1];

            expect(
                mockedDeliverEmailOtp
            ).toHaveBeenCalledWith(
                "new@example.com",
                code,
                "EMAIL_CHANGE"
            );

            expect(
                mockedCreateEmailOtpChallenge
            ).toHaveBeenCalledWith(
                expect.objectContaining({
                    userId: "user-123",
                    email: "new@example.com",
                    purpose: "EMAIL_CHANGE"
                })
            );
        });
    });

    describe("verifyEmailChangeOtp", () => {
        it("should verify and return the updated email", async () => {
            mockedFindUserById.mockResolvedValue([
                buildProfileUser()
            ]);

            mockedFindLatestPendingEmailOtp.mockResolvedValue(
                buildChallenge({
                    email: "new@example.com",
                    purpose: "EMAIL_CHANGE"
                })
            );

            mockedConsumeEmailOtp.mockResolvedValue(
                "verified"
            );

            const result = await verifyEmailChangeOtp(
                "user-123",
                {
                    email: "new@example.com",
                    code: "123456"
                }
            );

            expect(result).toEqual({
                email: "new@example.com",
                emailVerified: true,
                purpose: "EMAIL_CHANGE"
            });
        });

        it("should reject an email claimed during verification", async () => {
            mockedFindUserById.mockResolvedValue([
                buildProfileUser()
            ]);

            mockedFindLatestPendingEmailOtp.mockResolvedValue(
                buildChallenge({
                    email: "new@example.com",
                    purpose: "EMAIL_CHANGE"
                })
            );

            mockedConsumeEmailOtp.mockResolvedValue(
                "email_taken"
            );

            await expect(
                verifyEmailChangeOtp("user-123", {
                    email: "new@example.com",
                    code: "123456"
                })
            ).rejects.toThrow(
                "Email is already registered"
            );
        });

        it("should reject an inactive user before verification", async () => {
            mockedFindUserById.mockResolvedValue([
                buildProfileUser({
                    status: "BLOCKED"
                })
            ]);

            await expect(
                verifyEmailChangeOtp("user-123", {
                    email: "new@example.com",
                    code: "123456"
                })
            ).rejects.toThrow(
                "User account is not active"
            );

            expect(
                mockedConsumeEmailOtp
            ).not.toHaveBeenCalled();
        });
    });
});

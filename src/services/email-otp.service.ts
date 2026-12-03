import bcrypt from "bcrypt";
import { randomInt, randomUUID } from "crypto";

import {
    EmailOtpPurpose,
    RequestEmailOtpDto,
    VerifyEmailOtpDto
} from "../dtos/auth/email-otp.dto";

import {
    validateRequestEmailOtp,
    validateVerifyEmailOtp
} from "../validators/auth/email-otp.validator";

import {
    findUserByEmail,
    findUserById
} from "../repositories/user.repository";

import {
    consumeEmailOtp,
    createEmailOtpChallenge,
    findLatestPendingEmailOtp,
    incrementFailedEmailOtpAttempt,
    invalidatePendingEmailOtps,
    markEmailOtpExpired,
    markEmailOtpLocked
} from "../repositories/email-otp.repository";

import { deliverEmailOtp } from "./email-otp-delivery.service";

import { AppError } from "../utils/app-error";

const OTP_BCRYPT_SALT_ROUNDS = 10;
const OTP_EXPIRY_MS = 5 * 60 * 1000;
const OTP_RESEND_COOLDOWN_MS = 60 * 1000;
const OTP_MAX_ATTEMPTS = 5;

interface AuthenticatedUser {
    id: string;
    email: string;
    emailVerified: boolean;
    status: string;
}

const registrationResponse = (
    email: string,
    purpose: EmailOtpPurpose
) => ({
    email,
    purpose,
    expiresInSeconds: Math.floor(
        OTP_EXPIRY_MS / 1000
    ),
    resendAfterSeconds: Math.floor(
        OTP_RESEND_COOLDOWN_MS / 1000
    )
});

const getAuthenticatedUser = async (
    userId: string
): Promise<AuthenticatedUser> => {
    const users = await findUserById(userId);

    if (users.length === 0) {
        throw new AppError("User not found", 404);
    }

    const user = users[0];

    if (user.status !== "ACTIVE") {
        throw new AppError(
            "User account is not active",
            403
        );
    }

    return {
        id: user.id,
        email: user.email,
        emailVerified: Boolean(user.email_verified),
        status: user.status
    };
};

const assertEmailAvailable = async (
    userId: string,
    email: string
): Promise<void> => {
    const owners = await findUserByEmail(email);
    const ownedByAnotherUser = owners.some(
        (owner) => owner.id !== userId
    );

    if (ownedByAnotherUser) {
        throw new AppError(
            "Email is already registered",
            409
        );
    }
};

const generateOtp = (): string => {
    return randomInt(0, 1_000_000)
        .toString()
        .padStart(6, "0");
};

const issueEmailOtp = async (
    userId: string,
    email: string,
    purpose: EmailOtpPurpose,
    force = false
): Promise<void> => {
    const existingPending = await findLatestPendingEmailOtp(
        userId,
        email,
        purpose
    );

    if (
        !force &&
        existingPending &&
        existingPending.resendAvailableAt.getTime() >
            Date.now()
    ) {
        throw new AppError(
            "Please wait before requesting another OTP",
            429
        );
    }

    const code = generateOtp();
    const codeHash = await bcrypt.hash(
        code,
        OTP_BCRYPT_SALT_ROUNDS
    );

    await deliverEmailOtp(email, code, purpose);

    const now = Date.now();

    await createEmailOtpChallenge({
        id: randomUUID(),
        userId,
        email,
        purpose,
        codeHash,
        status: "PENDING",
        attempts: 0,
        maxAttempts: OTP_MAX_ATTEMPTS,
        expiresAt: new Date(now + OTP_EXPIRY_MS),
        resendAvailableAt: new Date(
            now + OTP_RESEND_COOLDOWN_MS
        )
    });
};

export const invalidateRegistrationOtps = async (
    userId: string
): Promise<void> => {
    await invalidatePendingEmailOtps(userId);
};

export const issueRegistrationOtpForUnverifiedUser = async (
    userId: string,
    email: string
) => {
    await issueEmailOtp(
        userId,
        email,
        "REGISTRATION",
        true
    );

    return {
        ...registrationResponse(email, "REGISTRATION"),
        verificationRequired: true as const
    };
};

export const requestRegistrationEmailOtp = async (
    data: RequestEmailOtpDto
) => {
    const validated = validateRequestEmailOtp({
        ...data,
        purpose: "REGISTRATION"
    });

    if (validated.errors.length > 0) {
        throw new AppError(
            validated.errors.join(", "),
            400
        );
    }

    const users = await findUserByEmail(validated.email);

    if (users.length === 0) {
        return registrationResponse(
            validated.email,
            "REGISTRATION"
        );
    }

    const user = users[0];

    if (
        user.status !== "INACTIVE" ||
        Boolean(user.email_verified)
    ) {
        return registrationResponse(
            validated.email,
            "REGISTRATION"
        );
    }

    await issueEmailOtp(
        user.id,
        validated.email,
        "REGISTRATION"
    );

    return registrationResponse(
        validated.email,
        "REGISTRATION"
    );
};

export const verifyRegistrationEmailOtp = async (
    data: VerifyEmailOtpDto
) => {
    const validated = validateVerifyEmailOtp({
        ...data,
        purpose: "REGISTRATION"
    });

    if (validated.errors.length > 0) {
        throw new AppError(
            validated.errors.join(", "),
            400
        );
    }

    const users = await findUserByEmail(validated.email);

    if (users.length === 0) {
        throw new AppError(
            "OTP has expired or is no longer valid. Request a new code",
            400,
            "EMAIL_OTP_EXPIRED"
        );
    }

    const user = users[0];

    const result = await verifyEmailOtp(
        user.id,
        validated.email,
        validated.code,
        "REGISTRATION"
    );

    if (result === "account_inactive") {
        throw new AppError(
            "User account is not active",
            403
        );
    }

    return {
        email: validated.email,
        emailVerified: true,
        purpose: "REGISTRATION"
    };
};

export const requestEmailChangeOtp = async (
    userId: string,
    data: RequestEmailOtpDto
) => {
    const validated = validateRequestEmailOtp({
        ...data,
        purpose: "EMAIL_CHANGE"
    });

    if (validated.errors.length > 0) {
        throw new AppError(
            validated.errors.join(", "),
            400
        );
    }

    const user = await getAuthenticatedUser(userId);

    if (user.email === validated.email) {
        if (user.emailVerified) {
            throw new AppError(
                "Email is already verified",
                409
            );
        }
    }

    await assertEmailAvailable(
        userId,
        validated.email
    );

    await issueEmailOtp(
        userId,
        validated.email,
        "EMAIL_CHANGE"
    );

    return registrationResponse(
        validated.email,
        "EMAIL_CHANGE"
    );
};

export const verifyEmailChangeOtp = async (
    userId: string,
    data: VerifyEmailOtpDto
) => {
    const validated = validateVerifyEmailOtp({
        ...data,
        purpose: "EMAIL_CHANGE"
    });

    if (validated.errors.length > 0) {
        throw new AppError(
            validated.errors.join(", "),
            400
        );
    }

    await getAuthenticatedUser(userId);

    const result = await verifyEmailOtp(
        userId,
        validated.email,
        validated.code,
        "EMAIL_CHANGE"
    );

    if (result === "email_taken") {
        throw new AppError(
            "Email is already registered",
            409
        );
    }

    return {
        email: validated.email,
        emailVerified: true,
        purpose: "EMAIL_CHANGE"
    };
};

const verifyEmailOtp = async (
    userId: string,
    email: string,
    code: string,
    purpose: EmailOtpPurpose
): Promise<string> => {
    const challenge = await findLatestPendingEmailOtp(
        userId,
        email,
        purpose
    );

    if (!challenge) {
        throw new AppError(
            "OTP has expired or is no longer valid. Request a new code",
            400,
            "EMAIL_OTP_EXPIRED"
        );
    }

    if (challenge.expiresAt.getTime() <= Date.now()) {
        await markEmailOtpExpired(challenge.id);

        throw new AppError(
            "OTP has expired. Request a new code",
            400,
            "EMAIL_OTP_EXPIRED"
        );
    }

    if (challenge.attempts >= challenge.maxAttempts) {
        await markEmailOtpLocked(challenge.id);

        throw new AppError(
            "Too many incorrect attempts. Request a new code",
            400
        );
    }

    const codeMatches = await bcrypt.compare(
        code,
        challenge.codeHash
    );

    if (!codeMatches) {
        const updated =
            await incrementFailedEmailOtpAttempt(
                challenge.id
            );

        if (updated?.status === "LOCKED") {
            throw new AppError(
                "Too many incorrect attempts. Request a new code",
                400
            );
        }

        throw new AppError(
            "Incorrect OTP. Please try again",
            400
        );
    }

    const result = await consumeEmailOtp(
        userId,
        challenge.id,
        email,
        purpose
    );

    if (result === "expired") {
        throw new AppError(
            "OTP has expired. Request a new code",
            400,
            "EMAIL_OTP_EXPIRED"
        );
    }

    if (result === "locked") {
        throw new AppError(
            "Too many incorrect attempts. Request a new code",
            400
        );
    }

    if (result === "not_found") {
        throw new AppError(
            "OTP has expired or is no longer valid. Request a new code",
            400,
            "EMAIL_OTP_EXPIRED"
        );
    }

    return result;
};

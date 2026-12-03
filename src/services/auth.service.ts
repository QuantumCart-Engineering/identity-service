import bcrypt from "bcrypt";
import { randomUUID } from "crypto";

import { RegisterDto } from "../dtos/auth/register.dto";
import { LoginDto } from "../dtos/auth/login.dto";
import { UpdateProfileDto } from "../dtos/auth/update-profile.dto";

import {
    validateRegisterRequest
} from "../validators/auth/register.validator";

import {
    validateLoginRequest
} from "../validators/auth/login.validator";

import {
    validateUpdateProfileRequest
} from "../validators/auth/update-profile.validator";

import {
    findUserByEmail,
    findUserByPhone,
    createUser,
    findUserForLogin,
    findUserById,
    updateInactiveRegistration,
    updateUserProfile
} from "../repositories/user.repository";

import {
    invalidateRegistrationOtps,
    issueRegistrationOtpForUnverifiedUser
} from "./email-otp.service";

import { AppError } from "../utils/app-error";

import { generateAccessToken } from "../utils/jwt";

import {
    INDIAN_MOBILE_REGEX,
    normalizeMobile
} from "../utils/mobile";

import {
    generateRefreshToken,
    hashRefreshToken
} from "../utils/refresh-token";

import {
    getRefreshTokenExpiry
} from "../utils/token-expiry";

import {
    createRefreshToken,
    findRefreshTokenByHash,
    revokeRefreshTokenByHash,
    rotateRefreshToken
} from "../repositories/refresh-token.repository";

const BCRYPT_SALT_ROUNDS = 12;

export const registerUser = async (
    data: RegisterDto
) => {
    // 1. Validate request
    const validationErrors =
        validateRegisterRequest(data);

    if (validationErrors.length > 0) {
        throw new AppError(
            validationErrors.join(", "),
            400
        );
    }

    // 2. Normalize user input
    const email = data.email.trim().toLowerCase();
    const rawPhone = data.phone?.trim() ?? "";
    const phone = rawPhone
        ? normalizeMobile(rawPhone)
        : null;
    const firstName = data.firstName.trim();
    const lastName = data.lastName.trim();

    if (phone && !INDIAN_MOBILE_REGEX.test(phone)) {
        throw new AppError(
            "Phone must be a valid 10-digit Indian mobile number",
            400
        );
    }

    // 3. Check duplicate email
    const existingEmail =
        await findUserByEmail(email);

    const existingUser = existingEmail[0];

    const pendingRegistration =
        existingUser &&
        existingUser.status === "INACTIVE" &&
        !Boolean(existingUser.email_verified);

    if (existingUser && !pendingRegistration) {
        throw new AppError(
            "Email is already registered",
            409
        );
    }

    // 4. Check duplicate phone
    if (phone) {
        const existingPhone =
            await findUserByPhone(phone);

        const phoneOwnedByAnotherUser =
            existingPhone.some(
                (owner) =>
                    owner.id !== existingUser?.id
            );

        if (phoneOwnedByAnotherUser) {
            throw new AppError(
                "Phone is already registered",
                409
            );
        }
    }

    // 5. Generate user ID
    const userId = existingUser?.id ?? randomUUID();

    // 6. Hash password
    const passwordHash = await bcrypt.hash(
        data.password,
        BCRYPT_SALT_ROUNDS
    );

    if (existingUser && pendingRegistration) {
        await updateInactiveRegistration(
            existingUser.id,
            email,
            phone,
            passwordHash,
            firstName,
            lastName
        );

        await invalidateRegistrationOtps(
            existingUser.id
        );

        return {
            id: existingUser.id,
            email,
            phone,
            firstName,
            lastName,
            verificationRequired: true
        };
    }

    // 7. Create an inactive user until the email is verified
    await createUser(
        userId,
        email,
        phone,
        passwordHash,
        firstName,
        lastName
    );

    // 8. Return safe user data
    return {
        id: userId,
        email,
        phone,
        firstName,
        lastName,
        verificationRequired: true
    };
};

export const loginUser = async (
    data: LoginDto
) => {
    // 1. Validate request
    const validationErrors =
        validateLoginRequest(data);

    if (validationErrors.length > 0) {
        throw new AppError(
            validationErrors.join(", "),
            400
        );
    }

    // 2. Normalize email
    const email = data.email.trim().toLowerCase();

    // 3. Find user
    const users =
        await findUserForLogin(email);

    if (users.length === 0) {
        throw new AppError(
            "Invalid email or password",
            401
        );
    }

    const user = users[0];

    const passwordMatches =
        await bcrypt.compare(
            data.password,
            user.password_hash
        );

    if (!passwordMatches) {
        throw new AppError(
            "Invalid email or password",
            401
        );
    }

    if (
        user.status === "INACTIVE" &&
        !Boolean(user.email_verified)
    ) {
        return await issueRegistrationOtpForUnverifiedUser(
            user.id,
            user.email
        );
    }

    // 4. Check account status
    if (user.status !== "ACTIVE") {
        throw new AppError(
            "User account is not active",
            403
        );
    }

    // 6. Generate access token
    const accessToken =
        generateAccessToken({
            userId: user.id,
            email: user.email,
            role: user.role
        });

    // 7. Generate refresh token
    const refreshToken =
        generateRefreshToken();

    const refreshTokenHash =
        hashRefreshToken(refreshToken);

    const refreshTokenId =
        randomUUID();

    const refreshTokenExpiresAt =
        getRefreshTokenExpiry();

    // 8. Store refresh token
    await createRefreshToken(
        refreshTokenId,
        user.id,
        refreshTokenHash,
        refreshTokenExpiresAt
    );

    // 9. Return authentication response
    return {
        accessToken,
        refreshToken,
        user: {
            id: user.id,
            email: user.email,
            phone: user.phone,
            firstName: user.first_name,
            lastName: user.last_name,
            role: user.role
        }
    };
};

export const getCurrentUser = async (
    userId: string
) => {
    const users =
        await findUserById(userId);

    if (users.length === 0) {
        throw new AppError(
            "User not found",
            404
        );
    }

    const user = users[0];

    // Check account status
    if (user.status !== "ACTIVE") {
        throw new AppError(
            "User account is not active",
            403
        );
    }

    return {
        id: user.id,
        email: user.email,
        phone: user.phone,
        firstName: user.first_name,
        lastName: user.last_name,
        role: user.role,
        status: user.status,
        emailVerified: user.email_verified,
        phoneVerified: user.phone_verified,
        createdAt: user.created_at,
        updatedAt: user.updated_at
    };
};

export const updateCurrentUser = async (
    userId: string,
    data: UpdateProfileDto
) => {
    // 1. Validate request
    const validationErrors =
        validateUpdateProfileRequest(data);

    if (validationErrors.length > 0) {
        throw new AppError(
            validationErrors.join(", "),
            400
        );
    }

    // 2. Find user
    const users =
        await findUserById(userId);

    if (users.length === 0) {
        throw new AppError(
            "User not found",
            404
        );
    }

    const user = users[0];

    // 3. Check account status
    if (user.status !== "ACTIVE") {
        throw new AppError(
            "User account is not active",
            403
        );
    }

    // 4. Apply only editable profile fields
    const firstName =
        data.firstName !== undefined
            ? data.firstName.trim()
            : user.first_name;

    const lastName =
        data.lastName !== undefined
            ? data.lastName.trim()
            : user.last_name;

    const phone =
        data.phone !== undefined
            ? data.phone === null ||
              data.phone.trim() === ""
                ? null
                : normalizeMobile(data.phone)
            : user.phone;

    try {
        await updateUserProfile(
            userId,
            firstName,
            lastName,
            phone
        );
    } catch (error) {
        if (
            (error as { code?: string }).code ===
            "ER_DUP_ENTRY"
        ) {
            throw new AppError(
                "Phone is already registered",
                409
            );
        }

        throw error;
    }

    // 5. Return the refreshed, safe profile
    return getCurrentUser(userId);
};

export const refreshAccessToken = async (
    refreshToken: string
) => {
    // 1. Validate refresh token
    if (!refreshToken) {
        throw new AppError(
            "Refresh token is required",
            400
        );
    }

    // 2. Hash incoming refresh token
    const tokenHash =
        hashRefreshToken(refreshToken);

    // 3. Find refresh token
    const tokens =
        await findRefreshTokenByHash(
            tokenHash
        );

    if (tokens.length === 0) {
        throw new AppError(
            "Invalid refresh token",
            401
        );
    }

    const tokenRecord = tokens[0];

    // 4. Check revocation
    if (tokenRecord.revoked_at !== null) {
        throw new AppError(
            "Refresh token has been revoked",
            401
        );
    }

    // 5. Check expiry
    if (
        new Date() >=
        new Date(tokenRecord.expires_at)
    ) {
        throw new AppError(
            "Refresh token has expired",
            401
        );
    }

    // 6. Find associated user
    const users =
        await findUserById(
            tokenRecord.user_id
        );

    if (users.length === 0) {
        throw new AppError(
            "User not found",
            404
        );
    }

    const user = users[0];

    // 7. Check account status
    if (user.status !== "ACTIVE") {
        throw new AppError(
            "User account is not active",
            403
        );
    }

    // 8. Generate new access token
    const accessToken =
        generateAccessToken({
            userId: user.id,
            email: user.email,
            role: user.role
        });

    // 9. Generate new refresh token
    const newRefreshToken =
        generateRefreshToken();

    const newRefreshTokenHash =
        hashRefreshToken(
            newRefreshToken
        );

    const newRefreshTokenId =
        randomUUID();

    const newRefreshTokenExpiresAt =
        getRefreshTokenExpiry();

    // 10. Atomically rotate refresh token
    await rotateRefreshToken(
        tokenRecord.id,
        newRefreshTokenId,
        user.id,
        newRefreshTokenHash,
        newRefreshTokenExpiresAt
    );

    // 11. Return new token pair
    return {
        accessToken,
        refreshToken: newRefreshToken
    };
};

export const logoutUser = async (
    refreshToken: string
): Promise<void> => {
    // 1. Validate refresh token
    if (!refreshToken) {
        throw new AppError(
            "Refresh token is required",
            400
        );
    }

    // 2. Hash refresh token
    const tokenHash =
        hashRefreshToken(refreshToken);

    // 3. Revoke refresh token
    const result =
        await revokeRefreshTokenByHash(
            tokenHash
        );

    if (result.affectedRows === 0) {
        throw new AppError(
            "Invalid or already revoked refresh token",
            401
        );
    }
};
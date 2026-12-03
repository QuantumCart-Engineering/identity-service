import { Router } from "express";

import {
    requestEmailChange,
    requestRegistrationOtp,
    verifyEmailChange,
    verifyRegistrationOtp
} from "../controllers/email-otp.controller";

import { authenticate } from "../middlewares/auth.middleware";
import { authRateLimiter } from "../middlewares/rate-limit.middleware";

const router = Router();

/**
 * @openapi
 * /api/v1/auth/email-otp/registration/request:
 *   post:
 *     tags:
 *       - Authentication
 *     summary: Request a registration email OTP
 *     description: Sends a verification code to a pending registration email.
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [email]
 *             properties:
 *               email:
 *                 type: string
 *                 format: email
 *     responses:
 *       200:
 *         description: Verification request accepted
 *       400:
 *         description: Invalid email
 *       429:
 *         description: Resend cooldown or rate limit reached
 *       502:
 *         description: Email provider failed to send the OTP
 *       503:
 *         description: Email OTP delivery is not configured
 */
router.post(
    "/registration/request",
    authRateLimiter,
    requestRegistrationOtp
);

/**
 * @openapi
 * /api/v1/auth/email-otp/registration/verify:
 *   post:
 *     tags:
 *       - Authentication
 *     summary: Verify a registration email OTP
 *     description: Verifies the OTP and activates the registered account.
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [email, code]
 *             properties:
 *               email:
 *                 type: string
 *                 format: email
 *               code:
 *                 type: string
 *                 example: "123456"
 *     responses:
 *       200:
 *         description: Email verified successfully
 *       400:
 *         description: Invalid, expired, locked, or incorrect OTP
 *       403:
 *         description: User account is not active
 *       429:
 *         description: Too many requests
 */
router.post(
    "/registration/verify",
    authRateLimiter,
    verifyRegistrationOtp
);

/**
 * @openapi
 * /api/v1/auth/email-otp/change/request:
 *   post:
 *     tags:
 *       - Authentication
 *     summary: Request an email change OTP
 *     description: Sends a verification code to a new email address. The current email remains active until verification.
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [email]
 *             properties:
 *               email:
 *                 type: string
 *                 format: email
 *     responses:
 *       200:
 *         description: Verification request accepted
 *       400:
 *         description: Invalid email
 *       401:
 *         description: Authentication required
 *       409:
 *         description: Email is already registered or verified
 *       429:
 *         description: Resend cooldown or rate limit reached
 *       502:
 *         description: Email provider failed to send the OTP
 *       503:
 *         description: Email OTP delivery is not configured
 */
router.post(
    "/change/request",
    authenticate,
    authRateLimiter,
    requestEmailChange
);

/**
 * @openapi
 * /api/v1/auth/email-otp/change/verify:
 *   post:
 *     tags:
 *       - Authentication
 *     summary: Verify an email change OTP
 *     description: Verifies the new email OTP and atomically updates the account email.
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [email, code]
 *             properties:
 *               email:
 *                 type: string
 *                 format: email
 *               code:
 *                 type: string
 *                 example: "123456"
 *     responses:
 *       200:
 *         description: Email updated successfully
 *       400:
 *         description: Invalid, expired, locked, or incorrect OTP
 *       401:
 *         description: Authentication required
 *       403:
 *         description: User account is not active
 *       409:
 *         description: Email is already registered
 *       429:
 *         description: Too many requests
 */
router.post(
    "/change/verify",
    authenticate,
    authRateLimiter,
    verifyEmailChange
);

export default router;

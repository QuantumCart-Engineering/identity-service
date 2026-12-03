import { Request, Response } from "express";

import {
    RequestEmailOtpDto,
    VerifyEmailOtpDto
} from "../dtos/auth/email-otp.dto";

import {
    requestEmailChangeOtp,
    requestRegistrationEmailOtp,
    verifyEmailChangeOtp,
    verifyRegistrationEmailOtp
} from "../services/email-otp.service";

import { asyncHandler } from "../utils/async-handler";

export const requestRegistrationOtp = asyncHandler(
    async (req: Request, res: Response): Promise<void> => {
        const result =
            await requestRegistrationEmailOtp(
                req.body as RequestEmailOtpDto
            );

        res.status(200).json({
            success: true,
            message: "Verification code sent successfully",
            data: result
        });
    }
);

export const verifyRegistrationOtp = asyncHandler(
    async (req: Request, res: Response): Promise<void> => {
        const result =
            await verifyRegistrationEmailOtp(
                req.body as VerifyEmailOtpDto
            );

        res.status(200).json({
            success: true,
            message: "Email verified successfully",
            data: result
        });
    }
);

export const requestEmailChange = asyncHandler(
    async (req: Request, res: Response): Promise<void> => {
        const result = await requestEmailChangeOtp(
            req.user!.userId,
            req.body as RequestEmailOtpDto
        );

        res.status(200).json({
            success: true,
            message: "Verification code sent successfully",
            data: result
        });
    }
);

export const verifyEmailChange = asyncHandler(
    async (req: Request, res: Response): Promise<void> => {
        const result = await verifyEmailChangeOtp(
            req.user!.userId,
            req.body as VerifyEmailOtpDto
        );

        res.status(200).json({
            success: true,
            message: "Email updated successfully",
            data: result
        });
    }
);

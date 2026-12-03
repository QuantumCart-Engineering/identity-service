import { Request, Response } from "express";

import {
    adminUserService
} from "../services/admin-user.service";

import {
    parseAdminListQuery
} from "../validators/admin/user.validator";

import { AppError } from "../utils/app-error";
import { asyncHandler } from "../utils/async-handler";

const getAuthorization = (
    req: Request
): string => {
    const header = req.headers.authorization;

    if (typeof header !== "string" || !header.trim()) {
        throw new AppError(
            "Authentication token is required",
            401
        );
    }

    return header.trim();
};

const getUserIdParam = (
    req: Request
): string => {
    const value = getUserIdParam(req);

    if (typeof value !== "string" || !value.trim()) {
        throw new AppError("User id is required", 400);
    }

    return value.trim();
};

export const listUsers = asyncHandler(
    async (req: Request, res: Response): Promise<void> => {
        let query;

        try {
            query = parseAdminListQuery(req.query);
        } catch (error) {
            throw new AppError(
                (error as Error).message,
                400
            );
        }

        const result =
            await adminUserService.list(query);

        res.status(200).json({
            success: true,
            data: result.data,
            pagination: result.pagination
        });
    }
);

export const getUser = asyncHandler(
    async (req: Request, res: Response): Promise<void> => {
        const user =
            await adminUserService.get(
                getUserIdParam(req)
            );

        res.status(200).json({
            success: true,
            message: "User retrieved successfully",
            data: user
        });
    }
);

export const updateUser = asyncHandler(
    async (req: Request, res: Response): Promise<void> => {
        const user =
            await adminUserService.update(
                getUserIdParam(req),
                req.body,
                getAuthorization(req)
            );

        res.status(200).json({
            success: true,
            message: "User updated successfully",
            data: user
        });
    }
);

export const updateUserStatus = asyncHandler(
    async (req: Request, res: Response): Promise<void> => {
        const user =
            await adminUserService.updateStatus(
                getUserIdParam(req),
                req.body,
                getAuthorization(req)
            );

        res.status(200).json({
            success: true,
            message: "User status updated successfully",
            data: user
        });
    }
);

export const deleteUser = asyncHandler(
    async (req: Request, res: Response): Promise<void> => {
        await adminUserService.delete(
            getUserIdParam(req),
            req.user!.userId,
            getAuthorization(req)
        );

        res.status(200).json({
            success: true,
            message: "User permanently deleted"
        });
    }
);

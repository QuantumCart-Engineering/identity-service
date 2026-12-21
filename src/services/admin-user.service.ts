import {
    AdminListUsersQuery,
    AdminUpdateUserDto,
    AdminUserPage,
    AdminUserStatus,
    AdminUserView
} from "../dtos/admin/user.dto";

import {
    deleteCustomerUser,
    createUserDeletionOutboxEvent,
    findCustomerUserById,
    findCustomerUsers,
    updateCustomerUserProfile,
    updateCustomerUserStatus,
    updateCustomerUserStatusWithOutbox
} from "../repositories/admin-user.repository";

import {
    AdminUserDownstreamClient,
    createAdminUserDownstreamClient
} from "./admin-user.downstream";

import { AppError } from "../utils/app-error";
import {
    INDIAN_MOBILE_REGEX,
    normalizeMobile
} from "../utils/mobile";
import {
    validateAdminStatusRequest,
    validateAdminUpdateUserRequest
} from "../validators/admin/user.validator";

const toCustomerStatus = (
    status: AdminUserStatus
): "ACTIVE" | "BLOCKED" =>
    status === "ACTIVE" ? "ACTIVE" : "BLOCKED";

export class AdminUserService {
    constructor(
        private readonly downstream: AdminUserDownstreamClient =
            createAdminUserDownstreamClient()
    ) {}

    async list(
        query: AdminListUsersQuery
    ): Promise<AdminUserPage> {
        const { rows, total } =
            await findCustomerUsers(query);

        const totalPages =
            total === 0
                ? 0
                : Math.ceil(total / query.limit);

        return {
            data: rows,
            pagination: {
                page: query.page,
                limit: query.limit,
                total,
                totalPages,
                hasMore: query.page < totalPages
            }
        };
    }

    async get(userId: string): Promise<AdminUserView> {
        const user =
            await findCustomerUserById(userId);

        if (!user) {
            throw new AppError("User not found", 404);
        }

        return user;
    }

    async update(
        userId: string,
        data: AdminUpdateUserDto,
        authorization: string
    ): Promise<AdminUserView> {
        const errors =
            validateAdminUpdateUserRequest(data);

        if (errors.length > 0) {
            throw new AppError(errors.join(", "), 400);
        }

        const user = await this.get(userId);

        const firstName =
            data.firstName !== undefined
                ? data.firstName.trim()
                : user.firstName;

        const lastName =
            data.lastName !== undefined
                ? data.lastName.trim()
                : user.lastName;

        let phone: string | null = user.phone;

        if (data.phone !== undefined) {
            if (data.phone === null || data.phone.trim() === "") {
                phone = null;
            } else {
                phone = normalizeMobile(data.phone);

                if (!INDIAN_MOBILE_REGEX.test(phone)) {
                    throw new AppError(
                        "Phone must be a valid 10-digit Indian mobile number",
                        400
                    );
                }
            }
        }

        const status =
            data.status ?? user.status;

        try {
            await updateCustomerUserProfile(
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

        try {
            if (
                data.firstName !== undefined ||
                data.lastName !== undefined ||
                data.status !== undefined
            ) {
                await this.downstream.updateCustomerProfile(
                    userId,
                    {
                        firstName,
                        lastName,
                        status: toCustomerStatus(status)
                    },
                    authorization
                );
            }

            if (status !== user.status) {
                await updateCustomerUserStatusWithOutbox(
                    user,
                    status
                );
            }
        } catch (error) {
            await this.revertUpdate(
                userId,
                user,
                authorization
            );

            throw error;
        }

        return this.get(userId);
    }

    async updateStatus(
        userId: string,
        data: { status?: unknown },
        authorization: string
    ): Promise<AdminUserView> {
        const errors =
            validateAdminStatusRequest(data);

        if (errors.length > 0) {
            throw new AppError(errors.join(", "), 400);
        }

        return this.update(
            userId,
            { status: data.status as AdminUserStatus },
            authorization
        );
    }

    async delete(
        userId: string,
        adminUserId: string,
        authorization: string
    ): Promise<void> {
        if (userId === adminUserId) {
            throw new AppError(
                "Administrators cannot delete their own account",
                400
            );
        }

        const user = await this.get(userId);

        await createUserDeletionOutboxEvent(user);

        await this.downstream.deleteCustomerProfile(
            userId,
            authorization
        );
        await this.downstream.deleteCarts(
            userId,
            authorization
        );
        await this.downstream.anonymizeOrders(
            userId,
            authorization
        );

        const result =
            await deleteCustomerUser(userId);

        if (result.affectedRows === 0) {
            throw new AppError("User not found", 404);
        }
    }

    private async revertUpdate(
        userId: string,
        user: AdminUserView,
        authorization: string
    ): Promise<void> {
        try {
            await updateCustomerUserProfile(
                userId,
                user.firstName,
                user.lastName,
                user.phone
            );

            if (user.status !== undefined) {
                await updateCustomerUserStatus(
                    userId,
                    user.status
                );
            }

            await this.downstream.updateCustomerProfile(
                userId,
                {
                    firstName: user.firstName,
                    lastName: user.lastName,
                    status: toCustomerStatus(user.status)
                },
                authorization
            );
        } catch {
            return;
        }
    }
}

export const adminUserService =
    new AdminUserService();

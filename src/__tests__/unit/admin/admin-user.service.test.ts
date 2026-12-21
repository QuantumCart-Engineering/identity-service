import { AdminUserService } from "../../../services/admin-user.service";
import type { AdminUserDownstreamClient } from "../../../services/admin-user.downstream";

import {
    deleteCustomerUser,
    createUserDeletionOutboxEvent,
    findCustomerUserById,
    findCustomerUsers,
    updateCustomerUserProfile,
    updateCustomerUserStatus,
    updateCustomerUserStatusWithOutbox
} from "../../../repositories/admin-user.repository";

jest.mock("../../../repositories/admin-user.repository", () => ({
    deleteCustomerUser: jest.fn(),
    createUserDeletionOutboxEvent: jest.fn(),
    findCustomerUserById: jest.fn(),
    findCustomerUsers: jest.fn(),
    updateCustomerUserProfile: jest.fn(),
    updateCustomerUserStatus: jest.fn(),
    updateCustomerUserStatusWithOutbox: jest.fn()
}));

const mockedDeleteCustomerUser =
    deleteCustomerUser as jest.Mock;
const mockedFindCustomerUserById =
    findCustomerUserById as jest.Mock;
const mockedFindCustomerUsers =
    findCustomerUsers as jest.Mock;
const mockedUpdateCustomerUserProfile =
    updateCustomerUserProfile as jest.Mock;
const mockedUpdateCustomerUserStatus =
    updateCustomerUserStatus as jest.Mock;
const mockedUpdateCustomerUserStatusWithOutbox =
    updateCustomerUserStatusWithOutbox as jest.Mock;
const mockedCreateUserDeletionOutboxEvent =
    createUserDeletionOutboxEvent as jest.Mock;

const buildDownstream = (): AdminUserDownstreamClient => ({
    updateCustomerProfile: jest.fn().mockResolvedValue(undefined),
    deleteCustomerProfile: jest.fn().mockResolvedValue(undefined),
    deleteCarts: jest.fn().mockResolvedValue(undefined),
    anonymizeOrders: jest.fn().mockResolvedValue(undefined)
});

const buildUser = () => ({
    id: "user-123",
    email: "asha@example.com",
    phone: "9876543210",
    firstName: "Asha",
    lastName: "Rao",
    status: "ACTIVE" as const,
    role: "CUSTOMER" as const,
    emailVerified: true,
    phoneVerified: false,
    createdAt: new Date("2026-01-01T00:00:00.000Z"),
    updatedAt: new Date("2026-01-01T00:00:00.000Z")
});

describe("AdminUserService", () => {
    beforeEach(() => {
        jest.clearAllMocks();

        mockedUpdateCustomerUserProfile
            .mockResolvedValue({ affectedRows: 1 });
        mockedUpdateCustomerUserStatus
            .mockResolvedValue({ affectedRows: 1 });
        mockedUpdateCustomerUserStatusWithOutbox
            .mockResolvedValue(undefined);
        mockedCreateUserDeletionOutboxEvent
            .mockResolvedValue(undefined);
        mockedDeleteCustomerUser
            .mockResolvedValue({ affectedRows: 1 });
    });

    it("lists users with pagination metadata", async () => {
        const user = buildUser();

        mockedFindCustomerUsers.mockResolvedValue({
            rows: [user],
            total: 21
        });

        const service = new AdminUserService(
            buildDownstream()
        );

        const result = await service.list({
            page: 1,
            limit: 20
        });

        expect(result.data).toEqual([user]);
        expect(result.pagination).toEqual({
            page: 1,
            limit: 20,
            total: 21,
            totalPages: 2,
            hasMore: true
        });
    });

    it("rejects protected fields before touching the database", async () => {
        const service = new AdminUserService(
            buildDownstream()
        );

        await expect(
            service.update(
                "user-123",
                { email: "new@example.com" } as never,
                "Bearer admin-token"
            )
        ).rejects.toThrow(
            "email cannot be changed by an administrator"
        );

        expect(mockedFindCustomerUserById)
            .not.toHaveBeenCalled();
    });

    it("updates editable fields and syncs customer profile data", async () => {
        const service = new AdminUserService(
            buildDownstream()
        );

        mockedFindCustomerUserById.mockResolvedValue(
            buildUser()
        );

        await service.update(
            "user-123",
            {
                firstName: " Asha ",
                status: "BLOCKED"
            },
            "Bearer admin-token"
        );

        expect(mockedUpdateCustomerUserProfile)
            .toHaveBeenCalledWith(
                "user-123",
                "Asha",
                "Rao",
                "9876543210"
            );
        expect(mockedUpdateCustomerUserStatusWithOutbox)
            .toHaveBeenCalledWith(
                expect.objectContaining({ id: "user-123" }),
                "BLOCKED"
            );
    });

    it("cleans dependent records before deleting the identity user", async () => {
        const downstream = buildDownstream();
        const service = new AdminUserService(
            downstream
        );

        mockedFindCustomerUserById.mockResolvedValue(
            buildUser()
        );

        const order: string[] = [];

        mockedCreateUserDeletionOutboxEvent
            .mockImplementation(async () => {
                order.push("notification");
            });
        (downstream.deleteCustomerProfile as jest.Mock)
            .mockImplementation(async () => {
                order.push("customer");
            });
        (downstream.deleteCarts as jest.Mock)
            .mockImplementation(async () => {
                order.push("cart");
            });
        (downstream.anonymizeOrders as jest.Mock)
            .mockImplementation(async () => {
                order.push("order");
            });
        mockedDeleteCustomerUser
            .mockImplementation(async () => {
                order.push("identity");
                return { affectedRows: 1 };
            });

        await service.delete(
            "user-123",
            "admin-123",
            "Bearer admin-token"
        );

        expect(order).toEqual([
            "notification",
            "customer",
            "cart",
            "order",
            "identity"
        ]);
    });

    it("refuses to delete the signed-in administrator", async () => {
        const service = new AdminUserService(
            buildDownstream()
        );

        await expect(
            service.delete(
                "admin-123",
                "admin-123",
                "Bearer admin-token"
            )
        ).rejects.toThrow(
            "Administrators cannot delete their own account"
        );

        expect(mockedDeleteCustomerUser)
            .not.toHaveBeenCalled();
    });
});

import { updateCurrentUser } from "../../../services/auth.service";

import {
    findUserById,
    updateUserProfile
} from "../../../repositories/user.repository";

jest.mock("../../../repositories/user.repository", () => ({
    findUserById: jest.fn(),
    updateUserProfile: jest.fn()
}));

const mockedFindUserById =
    findUserById as jest.Mock;

const mockedUpdateUserProfile =
    updateUserProfile as jest.Mock;

const buildUser = (
    overrides: Record<string, unknown> = {}
) => ({
    id: "user-123",
    email: "test@example.com",
    phone: "9876543210",
    first_name: "Test",
    last_name: "User",
    status: "ACTIVE",
    role: "CUSTOMER",
    email_verified: 0,
    phone_verified: 0,
    created_at: new Date("2026-08-10T07:04:42.000Z"),
    updated_at: new Date("2026-08-10T07:04:42.000Z"),
    ...overrides
});

describe("updateCurrentUser", () => {
    beforeEach(() => {
        jest.clearAllMocks();
    });

    it("should update both names and return the refreshed profile", async () => {
        const existingUser = buildUser();

        const updatedUser = buildUser({
            first_name: "Updated",
            last_name: "Name"
        });

        mockedFindUserById
            .mockResolvedValueOnce([existingUser])
            .mockResolvedValueOnce([updatedUser]);

        const result = await updateCurrentUser(
            "user-123",
            {
                firstName: " Updated ",
                lastName: " Name "
            }
        );

        expect(mockedUpdateUserProfile)
            .toHaveBeenCalledWith(
                "user-123",
                "Updated",
                "Name",
                "9876543210"
            );

        expect(result).toMatchObject({
            id: "user-123",
            email: "test@example.com",
            phone: "9876543210",
            firstName: "Updated",
            lastName: "Name"
        });
    });

    it("should preserve fields that are not supplied", async () => {
        const existingUser = buildUser();

        const updatedUser = buildUser({
            first_name: "Updated"
        });

        mockedFindUserById
            .mockResolvedValueOnce([existingUser])
            .mockResolvedValueOnce([updatedUser]);

        await updateCurrentUser(
            "user-123",
            {
                firstName: "Updated"
            }
        );

        expect(mockedUpdateUserProfile)
            .toHaveBeenCalledWith(
                "user-123",
                "Updated",
                "User",
                "9876543210"
            );
    });

    it("should update only the last name when supplied", async () => {
        const existingUser = buildUser();

        const updatedUser = buildUser({
            last_name: "Updated"
        });

        mockedFindUserById
            .mockResolvedValueOnce([existingUser])
            .mockResolvedValueOnce([updatedUser]);

        await updateCurrentUser(
            "user-123",
            {
                lastName: "Updated"
            }
        );

        expect(mockedUpdateUserProfile)
            .toHaveBeenCalledWith(
                "user-123",
                "Test",
                "Updated",
                "9876543210"
            );
    });

    it("should update and normalize the mobile number", async () => {
        const existingUser = buildUser();

        const updatedUser = buildUser({
            phone: "9123456789",
            phone_verified: 0
        });

        mockedFindUserById
            .mockResolvedValueOnce([existingUser])
            .mockResolvedValueOnce([updatedUser]);

        const result = await updateCurrentUser(
            "user-123",
            {
                phone: "+91 91234 56789"
            }
        );

        expect(mockedUpdateUserProfile)
            .toHaveBeenCalledWith(
                "user-123",
                "Test",
                "User",
                "9123456789"
            );

        expect(result.phone).toBe("9123456789");
    });

    it("should allow clearing the mobile number", async () => {
        const existingUser = buildUser();

        const updatedUser = buildUser({
            phone: null
        });

        mockedFindUserById
            .mockResolvedValueOnce([existingUser])
            .mockResolvedValueOnce([updatedUser]);

        await updateCurrentUser(
            "user-123",
            {
                phone: ""
            }
        );

        expect(mockedUpdateUserProfile)
            .toHaveBeenCalledWith(
                "user-123",
                "Test",
                "User",
                null
            );
    });

    it("should reject a request with no profile fields", async () => {
        await expect(
            updateCurrentUser("user-123", {})
        ).rejects.toThrow(
            "At least one profile field is required"
        );

        expect(mockedFindUserById)
            .not.toHaveBeenCalled();

        expect(mockedUpdateUserProfile)
            .not.toHaveBeenCalled();
    });

    it("should throw an error when user does not exist", async () => {
        mockedFindUserById.mockResolvedValue([]);

        await expect(
            updateCurrentUser("unknown-user", {
                firstName: "Updated"
            })
        ).rejects.toThrow("User not found");

        expect(mockedUpdateUserProfile)
            .not.toHaveBeenCalled();
    });

    it("should reject updates for inactive users", async () => {
        mockedFindUserById.mockResolvedValue([
            buildUser({
                status: "INACTIVE"
            })
        ]);

        await expect(
            updateCurrentUser("user-123", {
                firstName: "Updated"
            })
        ).rejects.toThrow(
            "User account is not active"
        );

        expect(mockedUpdateUserProfile)
            .not.toHaveBeenCalled();
    });

    it("should map a duplicate phone constraint to a conflict", async () => {
        mockedFindUserById.mockResolvedValue([
            buildUser()
        ]);

        mockedUpdateUserProfile.mockRejectedValue({
            code: "ER_DUP_ENTRY"
        });

        await expect(
            updateCurrentUser("user-123", {
                phone: "9123456789"
            })
        ).rejects.toThrow(
            "Phone is already registered"
        );
    });
});

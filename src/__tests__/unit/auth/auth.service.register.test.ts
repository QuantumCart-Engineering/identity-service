import bcrypt from "bcrypt";

import { registerUser } from "../../../services/auth.service";

import {
    findUserByEmail,
    findUserByPhone,
    createUser,
    updateInactiveRegistration
} from "../../../repositories/user.repository";

import { invalidateRegistrationOtps } from "../../../services/email-otp.service";

import { validateRegisterRequest } from "../../../validators/auth/register.validator";

jest.mock("bcrypt");

jest.mock("../../../repositories/user.repository", () => ({
    findUserByEmail: jest.fn(),
    findUserByPhone: jest.fn(),
    createUser: jest.fn(),
    updateInactiveRegistration: jest.fn()
}));

jest.mock("../../../services/email-otp.service", () => ({
    invalidateRegistrationOtps: jest.fn(),
    issueRegistrationOtpForUnverifiedUser: jest.fn()
}));

jest.mock("../../../validators/auth/register.validator", () => ({
    validateRegisterRequest: jest.fn()
}));

const mockedValidateRegisterRequest =
    validateRegisterRequest as jest.MockedFunction<
        typeof validateRegisterRequest
    >;

const mockedFindUserByEmail =
    findUserByEmail as jest.MockedFunction<
        typeof findUserByEmail
    >;

const mockedFindUserByPhone =
    findUserByPhone as jest.MockedFunction<
        typeof findUserByPhone
    >;

const mockedCreateUser =
    createUser as jest.MockedFunction<
        typeof createUser
    >;

const mockedUpdateInactiveRegistration =
    updateInactiveRegistration as jest.MockedFunction<
        typeof updateInactiveRegistration
    >;

const mockedInvalidateRegistrationOtps =
    invalidateRegistrationOtps as jest.MockedFunction<
        typeof invalidateRegistrationOtps
    >;

const mockedBcryptHash =
    bcrypt.hash as jest.MockedFunction<
        typeof bcrypt.hash
    >;

describe("registerUser", () => {
    beforeEach(() => {
        jest.clearAllMocks();
    });

    it("should successfully register a new user", async () => {
        const data = {
            email: "Test@Example.com",
            phone: "9876543210",
            password: "Password@123",
            firstName: " Test ",
            lastName: " User "
        };

        mockedValidateRegisterRequest.mockReturnValue([]);

        mockedFindUserByEmail.mockResolvedValue([]);

        mockedFindUserByPhone.mockResolvedValue([]);

        mockedBcryptHash.mockResolvedValue(
            "hashed-password" as never
        );

        mockedCreateUser.mockResolvedValue(
            undefined as never
        );

        const result = await registerUser(data);

        expect(result).toEqual({
            id: expect.any(String),
            email: "test@example.com",
            phone: "9876543210",
            firstName: "Test",
            lastName: "User",
            verificationRequired: true
        });

        expect(mockedFindUserByEmail)
            .toHaveBeenCalledWith("test@example.com");

        expect(mockedFindUserByPhone)
            .toHaveBeenCalledWith("9876543210");

        expect(mockedBcryptHash)
            .toHaveBeenCalledWith(
                "Password@123",
                12
            );

        expect(mockedCreateUser)
            .toHaveBeenCalledWith(
                expect.any(String),
                "test@example.com",
                "9876543210",
                "hashed-password",
                "Test",
                "User"
            );
    });

    it("should reject registration when validation fails", async () => {
        const data = {
            email: "invalid-email",
            phone: "12345",
            password: "123",
            firstName: "Test",
            lastName: "User"
        };

        mockedValidateRegisterRequest.mockReturnValue([
            "Invalid email format",
            "Phone must contain exactly 10 digits"
        ]);

        await expect(
            registerUser(data)
        ).rejects.toThrow(
            "Invalid email format, Phone must contain exactly 10 digits"
        );

        expect(
            mockedFindUserByEmail
        ).not.toHaveBeenCalled();

        expect(
            mockedCreateUser
        ).not.toHaveBeenCalled();
    });

    it("should allow registration without a phone number", async () => {
        const data = {
            email: "test@example.com",
            password: "Password@123",
            firstName: "Test",
            lastName: "User"
        };

        mockedValidateRegisterRequest.mockReturnValue([]);
        mockedFindUserByEmail.mockResolvedValue([]);
        mockedBcryptHash.mockResolvedValue(
            "hashed-password" as never
        );
        mockedCreateUser.mockResolvedValue(
            undefined as never
        );

        const result = await registerUser(data);

        expect(result.phone).toBeNull();
        expect(mockedFindUserByPhone).not.toHaveBeenCalled();
        expect(mockedCreateUser).toHaveBeenCalledWith(
            expect.any(String),
            "test@example.com",
            null,
            "hashed-password",
            "Test",
            "User"
        );
    });

    it("should reject registration when email already exists", async () => {
        const data = {
            email: "test@example.com",
            phone: "9876543210",
            password: "Password@123",
            firstName: "Test",
            lastName: "User"
        };

        mockedValidateRegisterRequest.mockReturnValue([]);

        mockedFindUserByEmail.mockResolvedValue([
            {
                id: "existing-user"
            }
        ] as any);

        await expect(
            registerUser(data)
        ).rejects.toThrow(
            "Email is already registered"
        );

        expect(
            mockedFindUserByPhone
        ).not.toHaveBeenCalled();

        expect(
            mockedCreateUser
        ).not.toHaveBeenCalled();
    });

    it("should reject registration when phone already exists", async () => {
        const data = {
            email: "test@example.com",
            phone: "9876543210",
            password: "Password@123",
            firstName: "Test",
            lastName: "User"
        };

        mockedValidateRegisterRequest.mockReturnValue([]);

        mockedFindUserByEmail.mockResolvedValue([]);

        mockedFindUserByPhone.mockResolvedValue([
            {
                id: "existing-user"
            }
        ] as any);

        await expect(
            registerUser(data)
        ).rejects.toThrow(
            "Phone is already registered"
        );

        expect(
            mockedCreateUser
        ).not.toHaveBeenCalled();

        expect(
            mockedBcryptHash
        ).not.toHaveBeenCalled();
    });

    it("should restart registration for an inactive unverified account", async () => {
        const data = {
            email: " Test@Example.com ",
            phone: "9876543210",
            password: "NewPassword@123",
            firstName: "New",
            lastName: "Name"
        };

        mockedValidateRegisterRequest.mockReturnValue([]);

        mockedFindUserByEmail.mockResolvedValue([
            {
                id: "existing-user",
                email: "test@example.com",
                status: "INACTIVE",
                email_verified: false
            }
        ] as any);

        mockedFindUserByPhone.mockResolvedValue([
            {
                id: "existing-user"
            }
        ] as any);

        mockedBcryptHash.mockResolvedValue(
            "new-hashed-password" as never
        );

        mockedUpdateInactiveRegistration.mockResolvedValue(
            undefined as never
        );

        mockedInvalidateRegistrationOtps.mockResolvedValue(
            undefined
        );

        const result = await registerUser(data);

        expect(result).toEqual({
            id: "existing-user",
            email: "test@example.com",
            phone: "9876543210",
            firstName: "New",
            lastName: "Name",
            verificationRequired: true
        });

        expect(mockedUpdateInactiveRegistration)
            .toHaveBeenCalledWith(
                "existing-user",
                "test@example.com",
                "9876543210",
                "new-hashed-password",
                "New",
                "Name"
            );

        expect(mockedInvalidateRegistrationOtps)
            .toHaveBeenCalledWith("existing-user");

        expect(mockedCreateUser).not.toHaveBeenCalled();
    });

    it("should not overwrite a verified account", async () => {
        const data = {
            email: "test@example.com",
            password: "Password@123",
            firstName: "New",
            lastName: "Name"
        };

        mockedValidateRegisterRequest.mockReturnValue([]);

        mockedFindUserByEmail.mockResolvedValue([
            {
                id: "verified-user",
                email: "test@example.com",
                status: "ACTIVE",
                email_verified: true
            }
        ] as any);

        await expect(
            registerUser(data)
        ).rejects.toThrow(
            "Email is already registered"
        );

        expect(
            mockedUpdateInactiveRegistration
        ).not.toHaveBeenCalled();

        expect(
            mockedInvalidateRegistrationOtps
        ).not.toHaveBeenCalled();

        expect(
            mockedBcryptHash
        ).not.toHaveBeenCalled();

        expect(
            mockedCreateUser
        ).not.toHaveBeenCalled();
    });
});
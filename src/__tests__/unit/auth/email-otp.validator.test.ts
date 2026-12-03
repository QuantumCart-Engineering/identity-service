import {
    normalizeEmail,
    validateRequestEmailOtp,
    validateVerifyEmailOtp
} from "../../../validators/auth/email-otp.validator";

describe("email OTP validators", () => {
    describe("normalizeEmail", () => {
        it("should trim and lowercase an email", () => {
            expect(
                normalizeEmail(" Test@Example.COM ")
            ).toBe("test@example.com");
        });

        it("should return an empty string for missing input", () => {
            expect(normalizeEmail(undefined)).toBe("");
        });
    });

    describe("validateRequestEmailOtp", () => {
        it("should accept a valid request and default the purpose", () => {
            expect(
                validateRequestEmailOtp({
                    email: " Test@Example.com "
                })
            ).toEqual({
                email: "test@example.com",
                purpose: "REGISTRATION",
                errors: []
            });
        });

        it("should accept an explicit email change purpose", () => {
            expect(
                validateRequestEmailOtp({
                    email: "test@example.com",
                    purpose: "EMAIL_CHANGE"
                })
            ).toMatchObject({
                purpose: "EMAIL_CHANGE",
                errors: []
            });
        });

        it("should reject a missing email", () => {
            expect(
                validateRequestEmailOtp({
                    email: "   "
                }).errors
            ).toEqual(["Email is required"]);
        });

        it("should reject an invalid email", () => {
            expect(
                validateRequestEmailOtp({
                    email: "not-an-email"
                }).errors
            ).toEqual(["Invalid email format"]);
        });

        it("should fall back to registration for an invalid purpose", () => {
            expect(
                validateRequestEmailOtp({
                    email: "test@example.com",
                    purpose: "UNKNOWN" as never
                }).purpose
            ).toBe("REGISTRATION");
        });
    });

    describe("validateVerifyEmailOtp", () => {
        it("should accept a valid verification request", () => {
            expect(
                validateVerifyEmailOtp({
                    email: " Test@Example.com ",
                    code: " 123456 ",
                    purpose: "EMAIL_CHANGE"
                })
            ).toEqual({
                email: "test@example.com",
                code: "123456",
                purpose: "EMAIL_CHANGE",
                errors: []
            });
        });

        it("should require a six digit code", () => {
            expect(
                validateVerifyEmailOtp({
                    email: "test@example.com",
                    code: "12345"
                }).errors
            ).toEqual(["OTP must be exactly 6 digits"]);
        });

        it("should reject a non-numeric code", () => {
            expect(
                validateVerifyEmailOtp({
                    email: "test@example.com",
                    code: "12a456"
                }).errors
            ).toEqual(["OTP must be exactly 6 digits"]);
        });

        it("should report both email and code errors", () => {
            expect(
                validateVerifyEmailOtp({
                    email: "",
                    code: ""
                }).errors
            ).toEqual([
                "Email is required",
                "OTP must be exactly 6 digits"
            ]);
        });
    });
});

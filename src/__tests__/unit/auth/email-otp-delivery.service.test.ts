import nodemailer from "nodemailer";

import { deliverEmailOtp } from "../../../services/email-otp-delivery.service";

jest.mock("nodemailer", () => ({
    createTransport: jest.fn()
}));

const mockedCreateTransport =
    nodemailer.createTransport as jest.Mock;

const ENV_KEYS = [
    "NODE_ENV",
    "EMAIL_PROVIDER",
    "SMTP_HOST",
    "SMTP_PORT",
    "SMTP_SECURE",
    "SMTP_USER",
    "SMTP_PASSWORD",
    "SMTP_PASS",
    "SMTP_FROM_EMAIL",
    "SMTP_FROM_NAME",
    "EMAIL_FROM"
];

const originalEnv: Record<string, string | undefined> = {};

for (const key of ENV_KEYS) {
    originalEnv[key] = process.env[key];
}

const resetEnvironment = (): void => {
    for (const key of ENV_KEYS) {
        delete process.env[key];
    }
};

describe("deliverEmailOtp", () => {
    const sendMail = jest.fn();
    const verify = jest.fn();

    beforeEach(() => {
        resetEnvironment();

        sendMail.mockReset();
        sendMail.mockResolvedValue({ messageId: "test" });

        verify.mockReset();
        verify.mockResolvedValue(true);

        mockedCreateTransport.mockReset();
        mockedCreateTransport.mockReturnValue({
            verify,
            sendMail
        });
    });

    afterAll(() => {
        resetEnvironment();

        for (const key of ENV_KEYS) {
            if (originalEnv[key] !== undefined) {
                process.env[key] = originalEnv[key];
            }
        }
    });

    it("should default to the mock provider in tests", async () => {
        process.env.NODE_ENV = "test";

        await deliverEmailOtp(
            "test@example.com",
            "123456",
            "REGISTRATION"
        );

        expect(
            mockedCreateTransport
        ).not.toHaveBeenCalled();
    });

    it("should keep the console provider safe in development", async () => {
        process.env.NODE_ENV = "development";
        process.env.EMAIL_PROVIDER = "console";

        const consoleSpy = jest
            .spyOn(console, "info")
            .mockImplementation(() => undefined);

        await deliverEmailOtp(
            "test@example.com",
            "123456",
            "REGISTRATION"
        );

        expect(consoleSpy).toHaveBeenCalledWith(
            "Console email provider is active; OTP email delivery is disabled. Configure SMTP credentials to send real emails."
        );
        expect(
            consoleSpy.mock.calls.flat().join(" ")
        ).not.toContain("123456");
        expect(
            mockedCreateTransport
        ).not.toHaveBeenCalled();

        consoleSpy.mockRestore();
    });

    it("should reject the console provider in production", async () => {
        process.env.NODE_ENV = "production";
        process.env.EMAIL_PROVIDER = "console";

        await expect(
            deliverEmailOtp(
                "test@example.com",
                "123456",
                "REGISTRATION"
            )
        ).rejects.toThrow(
            "Email OTP delivery is not configured"
        );
    });

    it("should reject the mock provider outside tests", async () => {
        process.env.NODE_ENV = "development";
        process.env.EMAIL_PROVIDER = "mock";

        await expect(
            deliverEmailOtp(
                "test@example.com",
                "123456",
                "REGISTRATION"
            )
        ).rejects.toThrow(
            "Email OTP delivery is not configured"
        );
    });

    it("should reject an unsupported provider", async () => {
        process.env.NODE_ENV = "development";
        process.env.EMAIL_PROVIDER = "carrier-pigeon";

        await expect(
            deliverEmailOtp(
                "test@example.com",
                "123456",
                "REGISTRATION"
            )
        ).rejects.toThrow(
            "Email OTP delivery is not configured"
        );
    });

    it("should reject SMTP delivery when credentials are missing", async () => {
        process.env.NODE_ENV = "development";

        const consoleSpy = jest
            .spyOn(console, "error")
            .mockImplementation(() => undefined);

        await expect(
            deliverEmailOtp(
                "test@example.com",
                "123456",
                "REGISTRATION"
            )
        ).rejects.toThrow(
            "Email OTP delivery is not configured. Missing required environment variables: SMTP_USER, SMTP_PASSWORD"
        );

        expect(consoleSpy).toHaveBeenCalledWith(
            "Email OTP delivery is not configured. Missing required environment variables: SMTP_USER, SMTP_PASSWORD"
        );

        expect(
            mockedCreateTransport
        ).not.toHaveBeenCalled();

        consoleSpy.mockRestore();
    });

    it("should use Gmail defaults when only credentials are configured", async () => {
        process.env.NODE_ENV = "development";
        process.env.SMTP_USER = "sender@gmail.com";
        process.env.SMTP_PASSWORD = "app-password";

        await deliverEmailOtp(
            "customer@example.com",
            "654321",
            "REGISTRATION"
        );

        expect(mockedCreateTransport).toHaveBeenCalledWith({
            host: "smtp.gmail.com",
            port: 587,
            secure: false,
            auth: {
                user: "sender@gmail.com",
                pass: "app-password"
            }
        });

        expect(verify).toHaveBeenCalledTimes(1);

        expect(sendMail).toHaveBeenCalledWith(
            expect.objectContaining({
                from: {
                    name: "QuantumCart",
                    address: "sender@gmail.com"
                },
                to: "customer@example.com",
                subject:
                    "Verify your QuantumCart account",
                text: expect.stringContaining(
                    "Verification code: 654321"
                ),
                html: expect.stringContaining("654321")
            })
        );

        const message = sendMail.mock.calls[0][0];

        expect(message.text).toContain("5 minutes");
        expect(message.text).toContain(
            "never share this code"
        );
        expect(message.html).toContain("QuantumCart");
        expect(message.html).toContain("5 minutes");
        expect(message.html).toContain(
            "never share this code"
        );
    });

    it("should send the email change template with custom SMTP settings", async () => {
        process.env.NODE_ENV = "production";
        process.env.EMAIL_PROVIDER = "smtp";
        process.env.SMTP_HOST = "smtp.example.com";
        process.env.SMTP_PORT = "465";
        process.env.SMTP_SECURE = "true";
        process.env.SMTP_USER = "mailer@example.com";
        process.env.SMTP_PASSWORD = "secret";
        process.env.SMTP_FROM_EMAIL =
            "no-reply@example.com";
        process.env.SMTP_FROM_NAME =
            "QuantumCart Support";

        await deliverEmailOtp(
            "customer@example.com",
            "112233",
            "EMAIL_CHANGE"
        );

        expect(mockedCreateTransport).toHaveBeenCalledWith({
            host: "smtp.example.com",
            port: 465,
            secure: true,
            auth: {
                user: "mailer@example.com",
                pass: "secret"
            }
        });

        expect(sendMail).toHaveBeenCalledWith(
            expect.objectContaining({
                from: {
                    name: "QuantumCart Support",
                    address: "no-reply@example.com"
                },
                to: "customer@example.com",
                subject:
                    "Confirm your QuantumCart email change",
                text: expect.stringContaining(
                    "Your current email remains active"
                ),
                html: expect.stringContaining(
                    "Your current email remains active"
                )
            })
        );
    });

    it("should map SMTP connection verification failures to a safe delivery error", async () => {
        process.env.NODE_ENV = "production";
        process.env.SMTP_USER = "sender@gmail.com";
        process.env.SMTP_PASSWORD = "app-password";

        const consoleSpy = jest
            .spyOn(console, "error")
            .mockImplementation(() => undefined);

        verify.mockRejectedValue(
            new Error(
                "535 Authentication failed for app-password with OTP 654321"
            )
        );

        await expect(
            deliverEmailOtp(
                "customer@example.com",
                "654321",
                "REGISTRATION"
            )
        ).rejects.toThrow(
            "Unable to send OTP email. Please try again"
        );

        expect(sendMail).not.toHaveBeenCalled();

        const logged = consoleSpy.mock.calls
            .flat()
            .join(" ");

        expect(logged).not.toContain("654321");
        expect(logged).not.toContain("app-password");
        expect(logged).not.toContain("535");

        consoleSpy.mockRestore();
    });

    it("should map SMTP send failures to a safe delivery error", async () => {
        process.env.NODE_ENV = "production";
        process.env.SMTP_USER = "sender@gmail.com";
        process.env.SMTP_PASSWORD = "app-password";

        const consoleSpy = jest
            .spyOn(console, "error")
            .mockImplementation(() => undefined);

        sendMail.mockRejectedValue(
            new Error("SMTP unavailable")
        );

        await expect(
            deliverEmailOtp(
                "customer@example.com",
                "654321",
                "REGISTRATION"
            )
        ).rejects.toThrow(
            "Unable to send OTP email. Please try again"
        );

        expect(consoleSpy).toHaveBeenCalledWith(
            "SMTP email delivery failed. Verify the SMTP credentials, host, port, and secure setting."
        );

        consoleSpy.mockRestore();
    });
});

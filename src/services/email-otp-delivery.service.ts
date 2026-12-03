import nodemailer from "nodemailer";

import type { EmailOtpPurpose } from "../dtos/auth/email-otp.dto";

import { AppError } from "../utils/app-error";

type EmailProviderName = "smtp" | "console" | "mock";

interface SmtpConfig {
    host: string;
    port: number;
    secure: boolean;
    user: string;
    password: string;
    fromEmail: string;
    fromName: string;
}

interface EmailTemplate {
    subject: string;
    text: string;
    html: string;
}

const DEFAULT_SMTP_HOST = "smtp.gmail.com";
const DEFAULT_SMTP_PORT = 587;
const DEFAULT_SMTP_SECURE = false;
const DEFAULT_FROM_NAME = "QuantumCart";

const CONFIGURATION_ERROR =
    "Email OTP delivery is not configured";
const DELIVERY_ERROR =
    "Unable to send OTP email. Please try again";

const getNodeEnv = (): string => {
    return process.env.NODE_ENV || "development";
};

const getProviderName = (): EmailProviderName => {
    const configuredProvider =
        process.env.EMAIL_PROVIDER?.trim().toLowerCase();

    if (configuredProvider) {
        if (configuredProvider === "smtp") {
            return "smtp";
        }

        if (configuredProvider === "console") {
            if (getNodeEnv() === "production") {
                throw new AppError(
                    CONFIGURATION_ERROR,
                    503
                );
            }

            return "console";
        }

        if (
            configuredProvider === "mock" &&
            getNodeEnv() === "test"
        ) {
            return "mock";
        }

        throw new AppError(CONFIGURATION_ERROR, 503);
    }

    if (getNodeEnv() === "test") {
        return "mock";
    }

    return "smtp";
};

const getPort = (): number => {
    const configuredPort = Number(
        process.env.SMTP_PORT?.trim()
    );

    if (
        Number.isInteger(configuredPort) &&
        configuredPort > 0 &&
        configuredPort <= 65_535
    ) {
        return configuredPort;
    }

    return DEFAULT_SMTP_PORT;
};

const getSecure = (): boolean => {
    const configuredSecure =
        process.env.SMTP_SECURE?.trim().toLowerCase();

    if (!configuredSecure) {
        return DEFAULT_SMTP_SECURE;
    }

    return ["true", "1", "yes"].includes(
        configuredSecure
    );
};

const getSmtpConfig = (): SmtpConfig => {
    const user = process.env.SMTP_USER?.trim() ?? "";
    const password = (
        process.env.SMTP_PASSWORD ??
        process.env.SMTP_PASS ??
        ""
    ).trim();
    const missingVariables: string[] = [];

    if (!user) {
        missingVariables.push("SMTP_USER");
    }

    if (!password) {
        missingVariables.push("SMTP_PASSWORD");
    }

    if (missingVariables.length > 0) {
        const message = `${CONFIGURATION_ERROR}. Missing required environment variables: ${missingVariables.join(
            ", "
        )}`;

        console.error(message);

        throw new AppError(message, 503);
    }

    const host =
        process.env.SMTP_HOST?.trim() ||
        DEFAULT_SMTP_HOST;
    const fromEmail =
        process.env.SMTP_FROM_EMAIL?.trim() ||
        process.env.EMAIL_FROM?.trim() ||
        user;
    const fromName =
        process.env.SMTP_FROM_NAME?.trim() ||
        DEFAULT_FROM_NAME;

    return {
        host,
        port: getPort(),
        secure: getSecure(),
        user,
        password,
        fromEmail,
        fromName
    };
};

const buildEmailTemplate = (
    purpose: EmailOtpPurpose,
    code: string
): EmailTemplate => {
    const isRegistration =
        purpose === "REGISTRATION";
    const subject = isRegistration
        ? "Verify your QuantumCart account"
        : "Confirm your QuantumCart email change";
    const heading = isRegistration
        ? "Welcome to QuantumCart"
        : "Confirm your new email address";
    const introduction = isRegistration
        ? "Use the verification code below to activate your QuantumCart account and start shopping with us."
        : "Use the verification code below to confirm this email address for your QuantumCart account.";
    const securityMessage = isRegistration
        ? "If you did not create a QuantumCart account, you can safely ignore this email."
        : "Your current email remains active until this change is confirmed. If you did not request this change, ignore this email and review your account security.";

    const text = [
        heading,
        "",
        introduction,
        "",
        `Verification code: ${code}`,
        "",
        "This code expires in 5 minutes.",
        "",
        "For your security, never share this code with anyone, including QuantumCart support.",
        "",
        securityMessage,
        "",
        "This is an automated message from QuantumCart. Please do not reply."
    ].join("\n");

    const html = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${subject}</title>
  </head>
  <body style="margin:0;padding:0;background-color:#f3f4f6;font-family:Arial,Helvetica,sans-serif;color:#111827;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#f3f4f6;">
      <tr>
        <td align="center" style="padding:32px 16px;">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background-color:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #e5e7eb;">
            <tr>
              <td style="background-color:#0f766e;padding:24px 32px;">
                <div style="font-size:24px;line-height:32px;font-weight:700;color:#ffffff;letter-spacing:-0.02em;">
                  QuantumCart
                </div>
                <div style="margin-top:4px;font-size:13px;line-height:20px;color:#ccfbf1;">
                  Secure checkout. Thoughtful delivery.
                </div>
              </td>
            </tr>
            <tr>
              <td style="padding:32px;">
                <h1 style="margin:0 0 16px;font-size:24px;line-height:32px;color:#111827;">
                  ${heading}
                </h1>
                <p style="margin:0 0 24px;font-size:16px;line-height:26px;color:#374151;">
                  ${introduction}
                </p>
                <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 24px;">
                  <tr>
                    <td align="center" style="background-color:#f0fdfa;border:1px solid #99f6e4;border-radius:12px;padding:24px;">
                      <div style="font-size:12px;line-height:18px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:#0f766e;">
                        Your verification code
                      </div>
                      <div style="margin-top:8px;font-size:36px;line-height:44px;font-weight:700;letter-spacing:8px;color:#111827;">
                        ${code}
                      </div>
                    </td>
                  </tr>
                </table>
                <p style="margin:0 0 16px;font-size:15px;line-height:24px;color:#374151;">
                  This code expires in <strong>5 minutes</strong>.
                </p>
                <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 24px;">
                  <tr>
                    <td style="background-color:#fffbeb;border-left:4px solid #f59e0b;border-radius:8px;padding:16px;">
                      <p style="margin:0;font-size:14px;line-height:22px;color:#78350f;">
                        For your security, never share this code with anyone, including QuantumCart support.
                      </p>
                    </td>
                  </tr>
                </table>
                <p style="margin:0;font-size:14px;line-height:22px;color:#4b5563;">
                  ${securityMessage}
                </p>
              </td>
            </tr>
            <tr>
              <td style="background-color:#f9fafb;padding:20px 32px;border-top:1px solid #e5e7eb;">
                <p style="margin:0;font-size:12px;line-height:20px;color:#6b7280;">
                  This is an automated message from QuantumCart. Please do not reply to this email.
                </p>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;

    return {
        subject,
        text,
        html
    };
};

const sendViaSmtp = async (
    email: string,
    code: string,
    purpose: EmailOtpPurpose
): Promise<void> => {
    const config = getSmtpConfig();
    const template = buildEmailTemplate(purpose, code);
    const transporter = nodemailer.createTransport({
        host: config.host,
        port: config.port,
        secure: config.secure,
        auth: {
            user: config.user,
            pass: config.password
        }
    });

    try {
        await transporter.verify();

        await transporter.sendMail({
            from: {
                name: config.fromName,
                address: config.fromEmail
            },
            to: email,
            subject: template.subject,
            text: template.text,
            html: template.html
        });
    } catch {
        console.error(
            "SMTP email delivery failed. Verify the SMTP credentials, host, port, and secure setting."
        );

        throw new AppError(DELIVERY_ERROR, 502);
    }
};

export const deliverEmailOtp = async (
    email: string,
    code: string,
    purpose: EmailOtpPurpose
): Promise<void> => {
    const provider = getProviderName();

    if (provider === "mock") {
        return;
    }

    if (provider === "console") {
        console.info(
            "Console email provider is active; OTP email delivery is disabled. Configure SMTP credentials to send real emails."
        );
        return;
    }

    await sendViaSmtp(email, code, purpose);
};

import {
    EmailOtpPurpose,
    RequestEmailOtpDto,
    VerifyEmailOtpDto
} from "../../dtos/auth/email-otp.dto";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const VALID_PURPOSES: EmailOtpPurpose[] = [
    "REGISTRATION",
    "EMAIL_CHANGE"
];

const validatePurpose = (
    purpose: unknown
): EmailOtpPurpose => {
    return VALID_PURPOSES.includes(
        purpose as EmailOtpPurpose
    )
        ? (purpose as EmailOtpPurpose)
        : "REGISTRATION";
};

export const normalizeEmail = (
    value: string | undefined
): string => {
    return (value ?? "").trim().toLowerCase();
};

export const validateRequestEmailOtp = (
    data: RequestEmailOtpDto
): {
    email: string;
    purpose: EmailOtpPurpose;
    errors: string[];
} => {
    const errors: string[] = [];
    const email = normalizeEmail(data.email);

    if (!email) {
        errors.push("Email is required");
    } else if (!EMAIL_REGEX.test(email)) {
        errors.push("Invalid email format");
    }

    return {
        email,
        purpose: validatePurpose(data.purpose),
        errors
    };
};

export const validateVerifyEmailOtp = (
    data: VerifyEmailOtpDto
): {
    email: string;
    code: string;
    purpose: EmailOtpPurpose;
    errors: string[];
} => {
    const errors: string[] = [];
    const email = normalizeEmail(data.email);
    const code = (data.code ?? "").trim();

    if (!email) {
        errors.push("Email is required");
    } else if (!EMAIL_REGEX.test(email)) {
        errors.push("Invalid email format");
    }

    if (!/^\d{6}$/.test(code)) {
        errors.push("OTP must be exactly 6 digits");
    }

    return {
        email,
        code,
        purpose: validatePurpose(data.purpose),
        errors
    };
};

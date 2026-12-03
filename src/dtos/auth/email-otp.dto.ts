export type EmailOtpPurpose =
    | "REGISTRATION"
    | "EMAIL_CHANGE";

export interface RequestEmailOtpDto {
    email?: string;
    purpose?: EmailOtpPurpose;
}

export interface VerifyEmailOtpDto {
    email?: string;
    code?: string;
    purpose?: EmailOtpPurpose;
}

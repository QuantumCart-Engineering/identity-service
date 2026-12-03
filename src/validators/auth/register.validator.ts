import { RegisterDto } from "../../dtos/auth/register.dto";
import {
    INDIAN_MOBILE_REGEX,
    normalizeMobile
} from "../../utils/mobile";

export const validateRegisterRequest = (
    data: RegisterDto
): string[] => {
    const errors: string[] = [];

    // Required fields
    if (!data.email?.trim()) {
        errors.push("Email is required");
    } else {
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

        if (!emailRegex.test(data.email.trim())) {
            errors.push("Invalid email format");
        }
    }

    if (data.phone !== undefined && data.phone !== null) {
        if (typeof data.phone !== "string") {
            errors.push("Phone must be a string");
        } else if (data.phone.trim() !== "") {
            const phone = normalizeMobile(data.phone);

            if (!INDIAN_MOBILE_REGEX.test(phone)) {
                errors.push(
                    "Phone must be a valid 10-digit Indian mobile number"
                );
            }
        }
    }

    if (!data.password) {
        errors.push("Password is required");
    } else if (data.password.length < 8) {
        errors.push("Password must be at least 8 characters long");
    }

    if (!data.firstName?.trim()) {
        errors.push("First name is required");
    }

    if (!data.lastName?.trim()) {
        errors.push("Last name is required");
    }

    return errors;
};

import { UpdateProfileDto } from "../../dtos/auth/update-profile.dto";
import {
    INDIAN_MOBILE_REGEX,
    normalizeMobile
} from "../../utils/mobile";

const NAME_MAX_LENGTH = 100;

export const validateUpdateProfileRequest = (
    data: UpdateProfileDto
): string[] => {
    const errors: string[] = [];

    const hasFirstName =
        data.firstName !== undefined;

    const hasLastName =
        data.lastName !== undefined;

    const hasPhone =
        data.phone !== undefined;

    if (!hasFirstName && !hasLastName && !hasPhone) {
        errors.push(
            "At least one profile field is required"
        );

        return errors;
    }

    if (hasFirstName) {
        if (
            typeof data.firstName !== "string" ||
            !data.firstName.trim()
        ) {
            errors.push("First name is required");
        } else if (
            data.firstName.trim().length >
            NAME_MAX_LENGTH
        ) {
            errors.push(
                `First name must be ${NAME_MAX_LENGTH} characters or fewer`
            );
        }
    }

    if (hasLastName) {
        if (
            typeof data.lastName !== "string" ||
            !data.lastName.trim()
        ) {
            errors.push("Last name is required");
        } else if (
            data.lastName.trim().length >
            NAME_MAX_LENGTH
        ) {
            errors.push(
                `Last name must be ${NAME_MAX_LENGTH} characters or fewer`
            );
        }
    }

    if (hasPhone && data.phone !== null) {
        if (typeof data.phone !== "string") {
            errors.push("Phone must be a string or null");
        } else if (data.phone.trim() !== "") {
            const phone = normalizeMobile(data.phone);

            if (!INDIAN_MOBILE_REGEX.test(phone)) {
                errors.push(
                    "Phone must be a valid 10-digit Indian mobile number"
                );
            }
        }
    }

    return errors;
};

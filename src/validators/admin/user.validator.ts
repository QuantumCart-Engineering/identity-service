import { AdminListUsersQuery, AdminUpdateUserDto, AdminUserStatus } from "../../dtos/admin/user.dto";

const NAME_MAX_LENGTH = 100;
const STATUSES: readonly AdminUserStatus[] = [
    "ACTIVE",
    "INACTIVE",
    "BLOCKED"
];

const hasOwn = (
    value: object,
    key: string
): boolean =>
    Object.prototype.hasOwnProperty.call(value, key);

const isStatus = (
    value: unknown
): value is AdminUserStatus =>
    typeof value === "string" &&
    STATUSES.includes(value as AdminUserStatus);

export const validateAdminUpdateUserRequest = (
    data: AdminUpdateUserDto
): string[] => {
    const errors: string[] = [];

    if (!data || typeof data !== "object") {
        return ["Request body is required"];
    }

    for (const field of [
        "email",
        "password",
        "passwordHash",
        "password_hash"
    ]) {
        if (hasOwn(data, field)) {
            errors.push(`${field} cannot be changed by an administrator`);
        }
    }

    const hasFirstName = hasOwn(data, "firstName");
    const hasLastName = hasOwn(data, "lastName");
    const hasPhone = hasOwn(data, "phone");
    const hasStatus = hasOwn(data, "status");

    if (!hasFirstName && !hasLastName && !hasPhone && !hasStatus) {
        errors.push("At least one editable field is required");
        return errors;
    }

    if (hasFirstName) {
        if (
            typeof data.firstName !== "string" ||
            !data.firstName.trim()
        ) {
            errors.push("First name is required");
        } else if (
            data.firstName.trim().length > NAME_MAX_LENGTH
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
            data.lastName.trim().length > NAME_MAX_LENGTH
        ) {
            errors.push(
                `Last name must be ${NAME_MAX_LENGTH} characters or fewer`
            );
        }
    }

    if (hasPhone && data.phone !== null) {
        if (typeof data.phone !== "string") {
            errors.push("Phone must be a string or null");
        }
    }

    if (hasStatus && !isStatus(data.status)) {
        errors.push("Status must be ACTIVE, INACTIVE or BLOCKED");
    }

    return errors;
};

export const validateAdminStatusRequest = (
    data: { status?: unknown }
): string[] => {
    if (!data || typeof data !== "object") {
        return ["Request body is required"];
    }

    return isStatus(data.status)
        ? []
        : ["Status must be ACTIVE, INACTIVE or BLOCKED"];
};

export const parseAdminListQuery = (query: {
    search?: unknown;
    status?: unknown;
    page?: unknown;
    limit?: unknown;
}): AdminListUsersQuery => {
    const errors: string[] = [];

    const search =
        typeof query.search === "string"
            ? query.search.trim().slice(0, 150)
            : "";

    const status =
        typeof query.status === "string" && query.status
            ? query.status
            : undefined;

    if (status && !isStatus(status)) {
        errors.push("Status must be ACTIVE, INACTIVE or BLOCKED");
    }

    const page = Number(query.page ?? 1);
    const limit = Number(query.limit ?? 20);

    if (!Number.isInteger(page) || page < 1) {
        errors.push("Page must be a positive integer");
    }

    if (!Number.isInteger(limit) || limit < 1 || limit > 100) {
        errors.push("Limit must be between 1 and 100");
    }

    if (errors.length > 0) {
        throw new Error(errors.join(", "));
    }

    return {
        search: search || undefined,
        status: status as AdminUserStatus | undefined,
        page,
        limit
    };
};

export type AdminUserStatus =
    | "ACTIVE"
    | "INACTIVE"
    | "BLOCKED";

export interface AdminUpdateUserDto {
    firstName?: string;
    lastName?: string;
    phone?: string | null;
    status?: AdminUserStatus;
}

export interface AdminListUsersQuery {
    search?: string;
    status?: AdminUserStatus;
    page: number;
    limit: number;
}

export interface AdminUserView {
    id: string;
    email: string;
    phone: string | null;
    firstName: string;
    lastName: string;
    status: AdminUserStatus;
    role: "CUSTOMER" | "ADMIN";
    emailVerified: boolean;
    phoneVerified: boolean;
    createdAt: Date;
    updatedAt: Date;
}

export interface AdminUserPage {
    data: AdminUserView[];
    pagination: {
        page: number;
        limit: number;
        total: number;
        totalPages: number;
        hasMore: boolean;
    };
}

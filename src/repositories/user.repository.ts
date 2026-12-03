import pool from "../config/database";

import {
    FIND_USER_BY_EMAIL,
    FIND_USER_BY_PHONE,
    CREATE_USER,
    UPDATE_INACTIVE_REGISTRATION,
    FIND_USER_FOR_LOGIN,
    FIND_USER_BY_ID,
    UPDATE_USER_PROFILE
} from "../queries/user.queries";

import { RowDataPacket, ResultSetHeader } from "mysql2";

import type { UserRole } from "../utils/jwt";

interface UserRow extends RowDataPacket {
    id: string;
    email: string;
    phone: string | null;
    first_name: string;
    last_name: string;
    status: "ACTIVE" | "INACTIVE" | "BLOCKED";
    role: UserRole;
    email_verified: boolean;
    phone_verified: boolean;
    created_at?: Date;
    updated_at?: Date;
}

export interface UserEmailLookupRow extends RowDataPacket {
    id: string;
    email: string;
    phone: string | null;
    status: "ACTIVE" | "INACTIVE" | "BLOCKED";
    email_verified: boolean;
}

interface LoginUserRow extends UserRow {
    password_hash: string;
}

export const findUserByEmail = async (
    email: string
): Promise<UserEmailLookupRow[]> => {
    const [rows] = await pool.execute<UserEmailLookupRow[]>(
        FIND_USER_BY_EMAIL,
        [email]
    );

    return rows;
};

export const findUserByPhone = async (
    phone: string
): Promise<RowDataPacket[]> => {
    const [rows] = await pool.execute<RowDataPacket[]>(
        FIND_USER_BY_PHONE,
        [phone]
    );

    return rows;
};

export const createUser = async (
    id: string,
    email: string,
    phone: string | null,
    passwordHash: string,
    firstName: string,
    lastName: string
): Promise<ResultSetHeader> => {
    const [result] = await pool.execute<ResultSetHeader>(
        CREATE_USER,
        [
            id,
            email,
            phone,
            passwordHash,
            firstName,
            lastName
        ]
    );

    return result;
};

export const updateInactiveRegistration = async (
    userId: string,
    email: string,
    phone: string | null,
    passwordHash: string,
    firstName: string,
    lastName: string
): Promise<ResultSetHeader> => {
    const [result] = await pool.execute<ResultSetHeader>(
        UPDATE_INACTIVE_REGISTRATION,
        [
            phone,
            passwordHash,
            firstName,
            lastName,
            userId,
            email
        ]
    );

    return result;
};

export const updateUserProfile = async (
    userId: string,
    firstName: string,
    lastName: string,
    phone: string | null
): Promise<ResultSetHeader> => {
    const [result] = await pool.execute<ResultSetHeader>(
        UPDATE_USER_PROFILE,
        [
            firstName,
            lastName,
            phone,
            phone,
            userId
        ]
    );

    return result;
};

export const findUserForLogin = async (
    email: string
): Promise<LoginUserRow[]> => {
    const [rows] = await pool.execute<LoginUserRow[]>(
        FIND_USER_FOR_LOGIN,
        [email]
    );

    return rows;
};

export const findUserById = async (
    userId: string
): Promise<UserRow[]> => {
    const [rows] = await pool.execute<UserRow[]>(
        FIND_USER_BY_ID,
        [userId]
    );

    return rows;
};

import pool from "../config/database";

import {
    AdminListUsersQuery,
    AdminUserStatus,
    AdminUserView
} from "../dtos/admin/user.dto";

import {
    COUNT_CUSTOMER_USERS_BASE,
    DELETE_CUSTOMER_USER,
    FIND_CUSTOMER_USERS_BASE,
    FIND_CUSTOMER_USER_BY_ID,
    UPDATE_CUSTOMER_USER_PROFILE,
    UPDATE_CUSTOMER_USER_STATUS
} from "../queries/admin-user.queries";

import {
    PoolConnection,
    ResultSetHeader,
    RowDataPacket
} from "mysql2/promise";
import { randomUUID } from "crypto";
import { outboxRepository } from "./outbox.repository";

export interface AdminUserRow extends RowDataPacket {
    id: string;
    email: string;
    phone: string | null;
    first_name: string;
    last_name: string;
    status: AdminUserStatus;
    role: "CUSTOMER" | "ADMIN";
    email_verified: number | boolean;
    phone_verified: number | boolean;
    created_at: Date;
    updated_at: Date;
}

interface CountRow extends RowDataPacket {
    total: number;
}

export const mapAdminUserRow = (
    row: AdminUserRow
): AdminUserView => ({
    id: row.id,
    email: row.email,
    phone: row.phone,
    firstName: row.first_name,
    lastName: row.last_name,
    status: row.status,
    role: row.role,
    emailVerified: Boolean(row.email_verified),
    phoneVerified: Boolean(row.phone_verified),
    createdAt: row.created_at,
    updatedAt: row.updated_at
});

const buildListClauses = (
    query: AdminListUsersQuery
): { clauses: string[]; params: (string | number)[] } => {
    const clauses: string[] = [];
    const params: (string | number)[] = [];

    if (query.search) {
        const term = `%${query.search}%`;

        clauses.push(
            "(email LIKE ? OR first_name LIKE ? OR last_name LIKE ? OR phone LIKE ?)"
        );
        params.push(term, term, term, term);
    }

    if (query.status) {
        clauses.push("status = ?");
        params.push(query.status);
    }

    return { clauses, params };
};

export const findCustomerUsers = async (
    query: AdminListUsersQuery
): Promise<{ rows: AdminUserView[]; total: number }> => {
    const { clauses, params } = buildListClauses(query);
    const where = clauses.length > 0
        ? ` AND ${clauses.join(" AND ")}`
        : "";

    const offset = (query.page - 1) * query.limit;

    // MySQL 8.0.22+ rejects DOUBLE bind parameters for LIMIT/OFFSET.
    // mysql2 binds JavaScript numbers as DOUBLE, so send the already
    // validated integers as strings; MySQL coerces them to integers while
    // the statement remains parameterized.
    const pagination = [
        String(query.limit),
        String(offset)
    ];

    const [rows] = await pool.execute<AdminUserRow[]>(
        `${FIND_CUSTOMER_USERS_BASE}${where}
         ORDER BY created_at DESC, id DESC
         LIMIT ? OFFSET ?`,
        [...params, ...pagination]
    );

    const [countRows] = await pool.execute<CountRow[]>(
        `${COUNT_CUSTOMER_USERS_BASE}${where}`,
        params
    );

    return {
        rows: rows.map(mapAdminUserRow),
        total: Number(countRows[0]?.total ?? 0)
    };
};

export const findCustomerUserById = async (
    userId: string
): Promise<AdminUserView | null> => {
    const [rows] = await pool.execute<AdminUserRow[]>(
        FIND_CUSTOMER_USER_BY_ID,
        [userId]
    );

    return rows.length > 0
        ? mapAdminUserRow(rows[0])
        : null;
};

export const updateCustomerUserProfile = async (
    userId: string,
    firstName: string,
    lastName: string,
    phone: string | null
): Promise<ResultSetHeader> => {
    const [result] = await pool.execute<ResultSetHeader>(
        UPDATE_CUSTOMER_USER_PROFILE,
        [firstName, lastName, phone, phone, userId]
    );

    return result;
};

export const updateCustomerUserStatus = async (
    userId: string,
    status: AdminUserStatus
): Promise<ResultSetHeader> => {
    const [result] = await pool.execute<ResultSetHeader>(
        UPDATE_CUSTOMER_USER_STATUS,
        [status, userId]
    );

    return result;
};

export const updateCustomerUserStatusWithOutbox = async (
    user: AdminUserView,
    status: AdminUserStatus
): Promise<void> => {
    const connection = await pool.getConnection();
    try {
        await connection.beginTransaction();
        const [result] = await connection.execute<ResultSetHeader>(
            UPDATE_CUSTOMER_USER_STATUS,
            [status, user.id]
        );
        if (result.affectedRows !== 1) {
            throw new Error("User status could not be updated");
        }
        await outboxRepository.create(connection, {
            id: randomUUID(),
            eventType: "UserStatusChanged",
            aggregateType: "user",
            aggregateId: user.id,
            payload: {
                userId: user.id,
                recipientEmail: user.email,
                recipientName: `${user.firstName} ${user.lastName}`.trim(),
                previousStatus: user.status,
                status
            }
        });
        await connection.commit();
    } catch (error) {
        await connection.rollback();
        throw error;
    } finally {
        connection.release();
    }
};

export const createUserDeletionOutboxEvent = async (
    user: AdminUserView
): Promise<void> => {
    const connection = await pool.getConnection();
    try {
        await connection.beginTransaction();
        await outboxRepository.create(connection, {
            id: randomUUID(),
            eventType: "UserDeletionRequested",
            aggregateType: "user",
            aggregateId: user.id,
            payload: {
                userId: user.id,
                recipientEmail: user.email,
                recipientName: `${user.firstName} ${user.lastName}`.trim()
            }
        });
        await connection.commit();
    } catch (error) {
        await connection.rollback();
        throw error;
    } finally {
        connection.release();
    }
};

export const deleteCustomerUser = async (
    userId: string
): Promise<ResultSetHeader> => {
    const [result] = await pool.execute<ResultSetHeader>(
        DELETE_CUSTOMER_USER,
        [userId]
    );

    return result;
};

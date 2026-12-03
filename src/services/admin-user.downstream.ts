import { DOWNSTREAM_SERVICE_URLS } from "../config/service-urls";
import { AppError } from "../utils/app-error";

export interface AdminUserDownstreamClient {
    updateCustomerProfile(
        identityUserId: string,
        payload: {
            firstName?: string;
            lastName?: string;
            status?: string;
        },
        authorization: string
    ): Promise<void>;
    deleteCustomerProfile(
        identityUserId: string,
        authorization: string
    ): Promise<void>;
    deleteCarts(
        userId: string,
        authorization: string
    ): Promise<void>;
    anonymizeOrders(
        userId: string,
        authorization: string
    ): Promise<void>;
}

const send = async (
    url: string,
    method: string,
    authorization: string,
    payload?: object
): Promise<void> => {
    let response: Response;

    try {
        response = await fetch(url, {
            method,
            headers: {
                Authorization: authorization,
                "Content-Type": "application/json"
            },
            body: payload ? JSON.stringify(payload) : undefined
        });
    } catch {
        throw new AppError(
            "Identity cleanup service is unavailable",
            502
        );
    }

    if (response.ok || response.status === 404) {
        return;
    }

    throw new AppError(
        `Identity cleanup failed with status ${response.status}`,
        502
    );
};

export const createAdminUserDownstreamClient =
    (): AdminUserDownstreamClient => ({
        updateCustomerProfile: async (
            identityUserId,
            payload,
            authorization
        ) => {
            await send(
                `${DOWNSTREAM_SERVICE_URLS.customer}/api/v1/internal/admin/users/${encodeURIComponent(identityUserId)}/profile`,
                "PATCH",
                authorization,
                payload
            );
        },
        deleteCustomerProfile: async (
            identityUserId,
            authorization
        ) => {
            await send(
                `${DOWNSTREAM_SERVICE_URLS.customer}/api/v1/internal/admin/users/${encodeURIComponent(identityUserId)}`,
                "DELETE",
                authorization
            );
        },
        deleteCarts: async (
            userId,
            authorization
        ) => {
            await send(
                `${DOWNSTREAM_SERVICE_URLS.cart}/api/v1/internal/admin/users/${encodeURIComponent(userId)}/carts`,
                "DELETE",
                authorization
            );
        },
        anonymizeOrders: async (
            userId,
            authorization
        ) => {
            await send(
                `${DOWNSTREAM_SERVICE_URLS.order}/api/v1/internal/admin/users/${encodeURIComponent(userId)}/orders/anonymize`,
                "PATCH",
                authorization
            );
        }
    });

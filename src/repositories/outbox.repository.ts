import type {
    PoolConnection,
    ResultSetHeader,
    RowDataPacket
} from "mysql2/promise";
import pool from "../config/database";
import { outboxQueries } from "../queries/outbox.queries";

export interface IdentityOutboxEvent {
    id: string;
    eventType: string;
    aggregateType: string;
    aggregateId: string;
    payload: Record<string, unknown>;
}

interface IdentityOutboxRow extends RowDataPacket {
    id: string;
    event_type: string;
    aggregate_type: string;
    aggregate_id: string;
    payload: string | Record<string, unknown>;
}

export class OutboxRepository {
    async create(
        connection: PoolConnection,
        event: IdentityOutboxEvent
    ): Promise<void> {
        await connection.execute<ResultSetHeader>(
            outboxQueries.create,
            [
                event.id,
                event.eventType,
                event.aggregateType,
                event.aggregateId,
                JSON.stringify(event.payload)
            ]
        );
    }

    async findPending(limit: number): Promise<IdentityOutboxRow[]> {
        const [rows] = await pool.execute<IdentityOutboxRow[]>(
            outboxQueries.findPending,
            [limit]
        );
        return rows;
    }

    async markPublished(id: string): Promise<void> {
        await pool.execute<ResultSetHeader>(outboxQueries.markPublished, [id]);
    }

    async markFailed(id: string): Promise<void> {
        await pool.execute<ResultSetHeader>(outboxQueries.markFailed, [id]);
    }
}

export const outboxRepository = new OutboxRepository();

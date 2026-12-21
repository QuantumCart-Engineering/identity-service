import { rabbitMQClient } from "../clients/rabbitmq.client";
import { OutboxRepository } from "../repositories/outbox.repository";

interface OutboxRow {
    id: string;
    event_type: string;
    aggregate_type: string;
    aggregate_id: string;
    payload: string | Record<string, unknown>;
}

export class OutboxPublisherService {
    private running = false;

    constructor(
        private readonly repository: OutboxRepository
    ) {}

    async start(): Promise<void> {
        if (this.running || !process.env.RABBITMQ_URL?.trim()) return;
        this.running = true;
        while (this.running) {
            try {
                await this.publishPendingEvents();
            } catch (error) {
                console.error("Identity Outbox Publisher error:", error);
            }
            await new Promise((resolve) => setTimeout(resolve, 5_000));
        }
    }

    async publishPendingEvents(): Promise<void> {
        const events = await this.repository.findPending(10);
        if (events.length === 0) return;
        await rabbitMQClient.connect();
        const channel = rabbitMQClient.getChannel();

        for (const row of events as OutboxRow[]) {
            try {
                const payload =
                    typeof row.payload === "string"
                        ? row.payload
                        : JSON.stringify(row.payload);
                channel.publish(
                    rabbitMQClient.getExchange(),
                    row.event_type,
                    Buffer.from(payload),
                    {
                        persistent: true,
                        contentType: "application/json",
                        messageId: row.id,
                        type: row.event_type
                    }
                );
                await channel.waitForConfirms();
                await this.repository.markPublished(row.id);
            } catch (error) {
                console.error(
                    `Failed to publish identity event ${row.event_type} (${row.id}):`,
                    error
                );
                await this.repository.markFailed(row.id);
            }
        }
    }

    async stop(): Promise<void> {
        this.running = false;
        await rabbitMQClient.close();
    }
}

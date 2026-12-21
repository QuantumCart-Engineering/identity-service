import dotenv from "dotenv";
import app from "./app";
import pool from "./config/database";
import {
    outboxRepository
} from "./repositories/outbox.repository";
import {
    OutboxPublisherService
} from "./services/outbox-publisher.service";

dotenv.config();

const PORT = Number(process.env.PORT) || 8001;
const outboxPublisher = new OutboxPublisherService(outboxRepository);

const startServer = async (): Promise<void> => {
    try {
        await pool.query("SELECT 1");

        console.log("✅ Connected to MySQL Database");

        app.listen(PORT, () => {
            console.log(`🚀 Identity Service is running on port ${PORT}`);
        });
        if (process.env.RABBITMQ_URL?.trim()) {
            void outboxPublisher.start();
        } else {
            console.warn(
                "RABBITMQ_URL is not configured; identity notification events remain in the outbox"
            );
        }
    } catch (error) {
        console.error("❌ Failed to connect to MySQL Database");
        console.error(error);

        process.exit(1);
    }
};

startServer();

const shutdown = async (): Promise<void> => {
    await outboxPublisher.stop();
    await pool.end();
    process.exit(0);
};

process.once("SIGINT", () => void shutdown());
process.once("SIGTERM", () => void shutdown());
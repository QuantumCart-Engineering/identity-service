import amqp, { ChannelModel, ConfirmChannel } from "amqplib";

class RabbitMQClient {
    private connection: ChannelModel | null = null;
    private channel: ConfirmChannel | null = null;

    async connect(): Promise<boolean> {
        const url = process.env.RABBITMQ_URL?.trim();
        if (!url) return false;
        if (this.connection && this.channel) return true;

        const connection = await amqp.connect(url);
        const channel = await connection.createConfirmChannel();
        const exchange =
            process.env.RABBITMQ_EXCHANGE?.trim() ||
            "quantumcart.events";
        await channel.assertExchange(exchange, "topic", { durable: true });

        connection.on("error", (error) => {
            console.error("Identity RabbitMQ connection error:", error);
        });
        connection.on("close", () => {
            this.connection = null;
            this.channel = null;
        });
        channel.on("close", () => {
            this.channel = null;
        });

        this.connection = connection;
        this.channel = channel;
        return true;
    }

    getChannel(): ConfirmChannel {
        if (!this.channel) {
            throw new Error("Identity RabbitMQ channel is not initialized");
        }
        return this.channel;
    }

    getExchange(): string {
        return process.env.RABBITMQ_EXCHANGE?.trim() ||
            "quantumcart.events";
    }

    async close(): Promise<void> {
        const channel = this.channel;
        const connection = this.connection;
        this.channel = null;
        this.connection = null;
        await channel?.close();
        await connection?.close();
    }
}

export const rabbitMQClient = new RabbitMQClient();

jest.mock("../../../config/database", () => ({
    __esModule: true,
    default: {
        getConnection: jest.fn()
    }
}));

jest.mock("../../../repositories/outbox.repository", () => ({
    outboxRepository: {
        create: jest.fn()
    }
}));

import pool from "../../../config/database";
import { outboxRepository } from "../../../repositories/outbox.repository";
import { consumeEmailOtp } from "../../../repositories/email-otp.repository";

describe("Registration email verification outbox", () => {
    const timeline: string[] = [];
    const connection = {
        beginTransaction: jest.fn(),
        execute: jest.fn(),
        commit: jest.fn(async () => {
            timeline.push("commit");
        }),
        rollback: jest.fn(),
        release: jest.fn()
    };

    beforeEach(() => {
        jest.clearAllMocks();
        timeline.length = 0;
        (pool.getConnection as jest.Mock).mockResolvedValue(connection);
        connection.beginTransaction.mockResolvedValue(undefined);
        connection.execute
            .mockResolvedValueOnce([[
                {
                    id: "challenge-1",
                    user_id: "user-1",
                    email: "asha@example.com",
                    purpose: "REGISTRATION",
                    code_hash: "hash",
                    status: "PENDING",
                    attempts: 0,
                    max_attempts: 5,
                    expires_at: new Date(Date.now() + 60_000),
                    resend_available_at: new Date()
                }
            ], []])
            .mockResolvedValueOnce([{ affectedRows: 1 }, []])
            .mockResolvedValueOnce([[{ first_name: "Asha" }], []])
            .mockResolvedValueOnce([{ affectedRows: 1 }, []]);
        (outboxRepository.create as jest.Mock).mockImplementation(
            async (_connection, event) => {
                timeline.push("outbox");
                expect(event).toMatchObject({
                    eventType: "UserEmailVerified",
                    aggregateType: "user",
                    aggregateId: "user-1",
                    payload: {
                        userId: "user-1",
                        recipientEmail: "asha@example.com",
                        recipientName: "Asha"
                    }
                });
            }
        );
    });

    it("stores the first-verification event before committing the account activation", async () => {
        await expect(
            consumeEmailOtp(
                "user-1",
                "challenge-1",
                "asha@example.com",
                "REGISTRATION"
            )
        ).resolves.toBe("verified");

        expect(outboxRepository.create).toHaveBeenCalledWith(
            connection,
            expect.objectContaining({ eventType: "UserEmailVerified" })
        );
        expect(timeline).toEqual(["outbox", "commit"]);
        expect(connection.release).toHaveBeenCalled();
    });
});

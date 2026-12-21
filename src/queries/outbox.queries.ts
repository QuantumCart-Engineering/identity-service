export const outboxQueries = {
    create: `
        INSERT INTO outbox_events (
            id, event_type, aggregate_type, aggregate_id, payload
        )
        VALUES (?, ?, ?, ?, ?)
    `,
    findPending: `
        SELECT id, event_type, aggregate_type, aggregate_id, payload
        FROM outbox_events
        WHERE status IN ('PENDING', 'FAILED')
          AND retry_count < 5
        ORDER BY created_at ASC
        LIMIT ?
    `,
    markPublished: `
        UPDATE outbox_events
        SET status = 'PUBLISHED',
            published_at = CURRENT_TIMESTAMP
        WHERE id = ?
    `,
    markFailed: `
        UPDATE outbox_events
        SET status = 'FAILED',
            retry_count = retry_count + 1
        WHERE id = ?
    `
};

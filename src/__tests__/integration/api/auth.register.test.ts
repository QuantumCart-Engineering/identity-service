import request from "supertest";
import { randomUUID } from "crypto";

import app from "../../../app";
import pool from "../../../config/database";
import { activateUser } from "../helpers/activate-user";

describe("POST /api/v1/auth/register - integration", () => {
    const testUser = {
        email: `api-register-${randomUUID()}@example.com`,
        phone: `7${Date.now().toString().slice(-9)}`,
        password: "Password@123",
        firstName: "API",
        lastName: "Test"
    };

    let registeredUserId: string;

    afterAll(async () => {
        await pool.execute(
            "DELETE FROM users WHERE email = ?",
            [testUser.email]
        );
    });

    it("should register a new user successfully", async () => {
        const response = await request(app)
            .post("/api/v1/auth/register")
            .send(testUser)
            .expect(201);

        expect(response.body).toMatchObject({
            success: true,
            message: "User registered successfully"
        });

        expect(response.body.data).toMatchObject({
            email: testUser.email,
            phone: testUser.phone,
            firstName: testUser.firstName,
            lastName: testUser.lastName,
            verificationRequired: true
        });

        expect(response.body.data.id).toBeDefined();

        registeredUserId = response.body.data.id;

        const [rows] = await pool.execute(
            "SELECT status, email_verified FROM users WHERE id = ?",
            [response.body.data.id]
        );

        expect(rows).toMatchObject([
            {
                status: "INACTIVE",
                email_verified: 0
            }
        ]);
    });

    it("should restart registration for the same inactive unverified account", async () => {
        const response = await request(app)
            .post("/api/v1/auth/register")
            .send({
                ...testUser,
                password: "NewPassword@123",
                firstName: "Restarted"
            })
            .expect(201);

        expect(response.body.data).toMatchObject({
            id: registeredUserId,
            email: testUser.email,
            firstName: "Restarted",
            lastName: testUser.lastName,
            verificationRequired: true
        });

        const [rows] = await pool.execute(
            `
            SELECT id, status, email_verified, first_name
            FROM users
            WHERE email = ?
            `,
            [testUser.email]
        );

        expect(rows).toMatchObject([
            {
                id: registeredUserId,
                status: "INACTIVE",
                email_verified: 0,
                first_name: "Restarted"
            }
        ]);
    });

    it("should return 409 once the email is verified", async () => {
        await activateUser(testUser.email);

        const response = await request(app)
            .post("/api/v1/auth/register")
            .send(testUser)
            .expect(409);

        expect(response.body).toMatchObject({
            success: false,
            message: "Email is already registered"
        });

        const [rows] = await pool.execute(
            `
            SELECT first_name, status, email_verified
            FROM users
            WHERE id = ?
            `,
            [registeredUserId]
        );

        expect(rows).toMatchObject([
            {
                first_name: "Restarted",
                status: "ACTIVE",
                email_verified: 1
            }
        ]);
    });

    it("should return 400 when registration data is invalid", async () => {
        const response = await request(app)
            .post("/api/v1/auth/register")
            .send({
                email: "invalid-email",
                phone: "12345",
                password: "123",
                firstName: "API",
                lastName: "Test"
            })
            .expect(400);

        expect(response.body.success).toBe(false);

        expect(response.body.message).toContain(
            "Invalid email format"
        );

        expect(response.body.message).toContain(
            "Phone must be a valid 10-digit Indian mobile number"
        );

        expect(response.body.message).toContain(
            "Password must be at least 8 characters long"
        );
    });
});
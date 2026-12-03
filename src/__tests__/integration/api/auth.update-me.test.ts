import request from "supertest";
import { randomUUID } from "crypto";

import app from "../../../app";
import pool from "../../../config/database";
import { activateUser } from "../helpers/activate-user";

describe("PATCH /api/v1/auth/me - integration", () => {
    const testUser = {
        email: `api-update-me-${randomUUID()}@example.com`,
        phone: `6${randomUUID().replace(/\D/g, "").padEnd(9, "0").slice(0, 9)}`,
        password: "Password@123",
        firstName: "Current",
        lastName: "User"
    };

    let accessToken: string;
    let userId: string;

    beforeAll(async () => {
        const registerResponse = await request(app)
            .post("/api/v1/auth/register")
            .send(testUser)
            .expect(201);

        userId = registerResponse.body.data.id;

        await activateUser(testUser.email);

        const loginResponse = await request(app)
            .post("/api/v1/auth/login")
            .send({
                email: testUser.email,
                password: testUser.password
            })
            .expect(200);

        accessToken =
            loginResponse.body.data.accessToken;
    });

    afterAll(async () => {
        await pool.execute(
            "DELETE FROM refresh_tokens WHERE user_id = ?",
            [userId]
        );

        await pool.execute(
            "DELETE FROM users WHERE id = ?",
            [userId]
        );
    });

    it("should return 401 when authentication token is missing", async () => {
        const response = await request(app)
            .patch("/api/v1/auth/me")
            .send({
                firstName: "Updated"
            })
            .expect(401);

        expect(response.body).toMatchObject({
            success: false,
            message: "Authentication token is required"
        });
    });

    it("should reject a request with no profile fields", async () => {
        const response = await request(app)
            .patch("/api/v1/auth/me")
            .set(
                "Authorization",
                `Bearer ${accessToken}`
            )
            .send({})
            .expect(400);

        expect(response.body).toMatchObject({
            success: false,
            message:
                "At least one profile field is required"
        });
    });

    it("should reject an empty first name", async () => {
        const response = await request(app)
            .patch("/api/v1/auth/me")
            .set(
                "Authorization",
                `Bearer ${accessToken}`
            )
            .send({
                firstName: "   "
            })
            .expect(400);

        expect(response.body).toMatchObject({
            success: false,
            message: "First name is required"
        });
    });

    it("should update the name and mobile without changing email", async () => {
        const response = await request(app)
            .patch("/api/v1/auth/me")
            .set(
                "Authorization",
                `Bearer ${accessToken}`
            )
            .send({
                firstName: " Updated ",
                lastName: " Name ",
                email: "attacker@example.com",
                phone: "9000000000"
            })
            .expect(200);

        expect(response.body).toMatchObject({
            success: true,
            message: "Profile updated successfully",
            data: {
                id: userId,
                email: testUser.email,
                phone: "9000000000",
                firstName: "Updated",
                lastName: "Name"
            }
        });

        const profileResponse = await request(app)
            .get("/api/v1/auth/me")
            .set(
                "Authorization",
                `Bearer ${accessToken}`
            )
            .expect(200);

        expect(profileResponse.body.data).toMatchObject({
            id: userId,
            email: testUser.email,
            phone: "9000000000",
            firstName: "Updated",
            lastName: "Name"
        });
    });

    it("should allow clearing the mobile number", async () => {
        const response = await request(app)
            .patch("/api/v1/auth/me")
            .set(
                "Authorization",
                `Bearer ${accessToken}`
            )
            .send({
                phone: null
            })
            .expect(200);

        expect(response.body.data).toMatchObject({
            phone: null
        });
    });

    it("should preserve the last name when only the first name is supplied", async () => {
        const response = await request(app)
            .patch("/api/v1/auth/me")
            .set(
                "Authorization",
                `Bearer ${accessToken}`
            )
            .send({
                firstName: "Another"
            })
            .expect(200);

        expect(response.body.data).toMatchObject({
            firstName: "Another",
            lastName: "Name"
        });
    });
});

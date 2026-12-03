jest.mock("../../../config/database", () => ({
    __esModule: true,
    default: {
        execute: jest.fn()
    }
}));

import pool from "../../../config/database";

import { findCustomerUsers } from "../../../repositories/admin-user.repository";

const mockedExecute = pool.execute as jest.Mock;

describe("admin-user.repository", () => {
    beforeEach(() => {
        jest.clearAllMocks();
    });

    it("binds LIMIT and OFFSET as strings for MySQL prepared statements", async () => {
        mockedExecute
            .mockResolvedValueOnce([[], []])
            .mockResolvedValueOnce([[{ total: 0 }], []]);

        const result = await findCustomerUsers({
            page: 1,
            limit: 10
        });

        expect(result).toEqual({
            rows: [],
            total: 0
        });

        const [listSql, listParams] = mockedExecute.mock.calls[0];

        expect(listSql).toContain(
            "LIMIT ? OFFSET ?"
        );
        expect(listParams).toEqual(["10", "0"]);

        const [countSql, countParams] =
            mockedExecute.mock.calls[1];

        expect(countSql).toContain(
            "COUNT(*) AS total"
        );
        expect(countParams).toEqual([]);
    });

    it("keeps search and status filters while paginating", async () => {
        mockedExecute
            .mockResolvedValueOnce([[], []])
            .mockResolvedValueOnce([[{ total: 0 }], []]);

        await findCustomerUsers({
            search: "asha",
            status: "ACTIVE",
            page: 3,
            limit: 25
        });

        const [listSql, listParams] = mockedExecute.mock.calls[0];

        expect(listSql).toContain(
            "(email LIKE ? OR first_name LIKE ? OR last_name LIKE ? OR phone LIKE ?)"
        );
        expect(listSql).toContain("status = ?");
        expect(listParams).toEqual([
            "%asha%",
            "%asha%",
            "%asha%",
            "%asha%",
            "ACTIVE",
            "25",
            "50"
        ]);

        const [countSql, countParams] =
            mockedExecute.mock.calls[1];

        expect(countSql).toContain("status = ?");
        expect(countParams).toEqual([
            "%asha%",
            "%asha%",
            "%asha%",
            "%asha%",
            "ACTIVE"
        ]);
    });
});

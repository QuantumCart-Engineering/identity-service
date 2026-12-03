import { requireAdmin } from "../../../middlewares/auth.middleware";

describe("requireAdmin", () => {
    it("allows authenticated administrators", () => {
        const next = jest.fn();

        requireAdmin(
            { user: { role: "ADMIN" } } as never,
            {} as never,
            next
        );

        expect(next).toHaveBeenCalledWith();
    });

    it("rejects customers", () => {
        const next = jest.fn();

        requireAdmin(
            { user: { role: "CUSTOMER" } } as never,
            {} as never,
            next
        );

        expect(next).toHaveBeenCalledWith(
            expect.objectContaining({
                statusCode: 403,
                message: "Insufficient permissions"
            })
        );
    });

    it("rejects requests without a verified user", () => {
        const next = jest.fn();

        requireAdmin(
            {} as never,
            {} as never,
            next
        );

        expect(next).toHaveBeenCalledWith(
            expect.objectContaining({
                statusCode: 401
            })
        );
    });
});

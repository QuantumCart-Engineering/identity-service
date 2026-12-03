import {
    parseAdminListQuery,
    validateAdminStatusRequest,
    validateAdminUpdateUserRequest
} from "../../../validators/admin/user.validator";

describe("admin user validators", () => {
    it("rejects attempts to change protected fields", () => {
        expect(
            validateAdminUpdateUserRequest({
                email: "new@example.com"
            } as never)
        ).toContain(
            "email cannot be changed by an administrator"
        );

        expect(
            validateAdminUpdateUserRequest({
                password: "secret"
            } as never)
        ).toContain(
            "password cannot be changed by an administrator"
        );
    });

    it("requires at least one editable field", () => {
        expect(
            validateAdminUpdateUserRequest({})
        ).toContain("At least one editable field is required");
    });

    it("accepts editable profile and status fields", () => {
        expect(
            validateAdminUpdateUserRequest({
                firstName: "Asha",
                lastName: "Rao",
                phone: "9876543210",
                status: "BLOCKED"
            })
        ).toEqual([]);
    });

    it("rejects invalid status values", () => {
        expect(
            validateAdminStatusRequest({ status: "DELETED" })
        ).toContain("Status must be ACTIVE, INACTIVE or BLOCKED");
    });

    it("parses list query values", () => {
        expect(
            parseAdminListQuery({
                search: " asha ",
                status: "ACTIVE",
                page: "2",
                limit: "10"
            })
        ).toEqual({
            search: "asha",
            status: "ACTIVE",
            page: 2,
            limit: 10
        });
    });

    it("rejects invalid pagination", () => {
        expect(() =>
            parseAdminListQuery({ page: "0", limit: "500" })
        ).toThrow();
    });
});

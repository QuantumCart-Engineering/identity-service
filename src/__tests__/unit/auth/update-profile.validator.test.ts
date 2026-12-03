import { validateUpdateProfileRequest } from "../../../validators/auth/update-profile.validator";

describe("validateUpdateProfileRequest", () => {
    it("should return no errors when both names are valid", () => {
        const errors = validateUpdateProfileRequest({
            firstName: "Updated",
            lastName: "User"
        });

        expect(errors).toEqual([]);
    });

    it("should allow updating only the first name", () => {
        const errors = validateUpdateProfileRequest({
            firstName: "Updated"
        });

        expect(errors).toEqual([]);
    });

    it("should allow updating only the last name", () => {
        const errors = validateUpdateProfileRequest({
            lastName: "Updated"
        });

        expect(errors).toEqual([]);
    });

    it("should allow updating only the phone number", () => {
        const errors = validateUpdateProfileRequest({
            phone: "+91 98765 43210"
        });

        expect(errors).toEqual([]);
    });

    it("should allow clearing the phone number", () => {
        expect(
            validateUpdateProfileRequest({ phone: null })
        ).toEqual([]);
        expect(
            validateUpdateProfileRequest({ phone: "" })
        ).toEqual([]);
    });

    it("should reject an invalid phone number", () => {
        const errors = validateUpdateProfileRequest({
            phone: "12345"
        });

        expect(errors).toContain(
            "Phone must be a valid 10-digit Indian mobile number"
        );
    });

    it("should require at least one profile field", () => {
        const errors = validateUpdateProfileRequest({});

        expect(errors).toEqual([
            "At least one profile field is required"
        ]);
    });

    it("should reject an empty first name", () => {
        const errors = validateUpdateProfileRequest({
            firstName: "   "
        });

        expect(errors).toContain(
            "First name is required"
        );
    });

    it("should reject a first name longer than 100 characters", () => {
        const errors = validateUpdateProfileRequest({
            firstName: "a".repeat(101)
        });

        expect(errors).toContain(
            "First name must be 100 characters or fewer"
        );
    });

    it("should reject an empty last name", () => {
        const errors = validateUpdateProfileRequest({
            lastName: "   "
        });

        expect(errors).toContain(
            "Last name is required"
        );
    });

    it("should reject a last name longer than 100 characters", () => {
        const errors = validateUpdateProfileRequest({
            lastName: "a".repeat(101)
        });

        expect(errors).toContain(
            "Last name must be 100 characters or fewer"
        );
    });

    it("should return all relevant errors for invalid names", () => {
        const errors = validateUpdateProfileRequest({
            firstName: "",
            lastName: ""
        });

        expect(errors).toEqual([
            "First name is required",
            "Last name is required"
        ]);
    });
});

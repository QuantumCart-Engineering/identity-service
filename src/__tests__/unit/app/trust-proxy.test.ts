import app from "../../../app";

describe("app proxy trust", () => {
    it("trusts exactly the API Gateway hop", () => {
        expect(app.get("trust proxy")).toBe(1);
    });
});

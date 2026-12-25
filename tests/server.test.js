
const request = require("supertest");
const app = require("../server");

describe("Inventory & Order Management API", () => {

    // Home API Test
    test("GET / should return 200", async () => {
        const response = await request(app).get("/");

        expect(response.statusCode).toBe(200);
        expect(response.text).toBe(
            "Inventory & Order Management API is Running!"
        );
    });

    // Database API Test
    test("GET /api/test-db should return 200", async () => {
        const response = await request(app).get("/api/test-db");

        expect(response.statusCode).toBe(200);
        expect(response.body.message).toBe(
            "Database working successfully!"
        );
        expect(response.body.time).toBeDefined();
    });

    // Authentication Test
    test("GET /api/products without token should return 401", async () => {
        const response = await request(app).get("/api/products");

        expect(response.statusCode).toBe(401);
    });

    // Customer Authentication Test
    test("GET /api/customers without token should return 401", async () => {
        const response = await request(app).get("/api/customers");

        expect(response.statusCode).toBe(401);
    });

    // Orders Authentication Test
    test("GET /api/orders without token should return 401", async () => {
        const response = await request(app).get("/api/orders");

        expect(response.statusCode).toBe(401);
    });

});
afterAll(async () => {
    await require("../db").closeDatabase();
});
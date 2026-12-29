
require("dotenv").config();

const express = require("express");
const cors = require("cors");
const pool = require("./db");

const app = express();

// Swagger imports
const swaggerUi = require("swagger-ui-express");
const swaggerSpec = require("./config/swagger");

// Import middleware
const authMiddleware = require("./middleware/authMiddleware");
const roleMiddleware = require("./middleware/roleMiddleware");
const errorMiddleware = require("./middleware/errorMiddleware");

// Import routes
const productRoutes = require("./routes/productRoutes");
const inventoryRoutes = require("./routes/inventoryRoutes");
const customerRoutes = require("./routes/customerRoutes");
const orderRoutes = require("./routes/orderRoutes");
const orderItemRoutes = require("./routes/orderItemRoutes");
const authRoutes = require("./routes/authRoutes");

// Basic middleware
app.use(cors());
app.use(express.json());

// Swagger Documentation
app.use(
    "/api-docs",
    swaggerUi.serve,
    swaggerUi.setup(swaggerSpec)
);

// Authentication routes
app.use("/api/auth", authRoutes);

// Protected routes
app.use("/api/products", authMiddleware, productRoutes);
app.use("/api/inventory", authMiddleware, inventoryRoutes);
app.use("/api/customers", authMiddleware, customerRoutes);
app.use("/api/order-items", authMiddleware, orderItemRoutes);
app.use("/api/orders", authMiddleware, orderRoutes);

// Admin only route
app.get(
    "/api/admin",
    authMiddleware,
    roleMiddleware("admin"),
    (req, res) => {
        res.status(200).json({
            message: "Welcome Admin! Access granted."
        });
    }
);

// Test routes
app.get("/test-inventory", (req, res) => {
    res.status(200).send("Inventory server is working!");
});

app.get("/test-route", (req, res) => {
    res.status(200).send("Test route is working!");
});

// Home route
app.get("/", (req, res) => {
    res.status(200).send(
        "Inventory & Order Management API is Running!"
    );
});

// Database test
app.get("/api/test-db", async (req, res) => {
    try {
        const result = await pool.query("SELECT NOW()");

        res.status(200).json({
            message: "Database working successfully!",
            time: result.rows[0].now
        });
    } catch (error) {
        console.error("Database error details:", error);

        res.status(500).json({
            message: "Database connection failed"
        });
    }
});

// Unknown routes
app.use((req, res) => {
    res.status(404).json({
        message: "Route not found"
    });
});

// Global Error Handling Middleware
app.use(errorMiddleware);

// Server configuration
const PORT = process.env.PORT || 3000;

// Start server only when running directly
if (require.main === module) {
    app.listen(PORT, () => {
        console.log(`Server running on http://localhost:${PORT}`);
    });
}

// Export app for Jest and Supertest
module.exports = app;

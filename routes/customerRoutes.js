
const express = require("express");
const router = express.Router();
const pool = require("../db");
const roleMiddleware = require("../middleware/roleMiddleware");

console.log("Customer routes loaded successfully!");

/**
 * @swagger
 * tags:
 *   name: Customers
 *   description: Customer management APIs
 */

/**
 * @swagger
 * /api/customers:
 *   get:
 *     summary: Get all customers
 *     tags: [Customers]
 *     responses:
 *       200:
 *         description: Customers fetched successfully
 *       500:
 *         description: Server error
 *
 *   post:
 *     summary: Add a new customer (Admin only)
 *     tags: [Customers]
 *     security:
 *       - BearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - customer_name
 *               - email
 *             properties:
 *               customer_name:
 *                 type: string
 *                 example: Rahul Sharma
 *               email:
 *                 type: string
 *                 example: rahul@example.com
 *               phone:
 *                 type: string
 *                 example: "9876543210"
 *     responses:
 *       201:
 *         description: Customer added successfully
 *       400:
 *         description: Required fields missing
 *       403:
 *         description: Admin access required
 *       409:
 *         description: Email already exists
 */
router.get("/", async (req, res) => {
    try {
        const result = await pool.query(
            "SELECT * FROM customers ORDER BY customer_id"
        );

        res.status(200).json({
            message: "Customers fetched successfully!",
            customers: result.rows
        });
    } catch (error) {
        console.error("Get customers error:", error.message);
        res.status(500).json({ message: "Server error" });
    }
});

router.post("/", roleMiddleware("admin"), async (req, res) => {
    const { customer_name, email, phone } = req.body;

    if (!customer_name || !email) {
        return res.status(400).json({
            message: "Customer name and email are required"
        });
    }

    try {
        const result = await pool.query(
            `INSERT INTO customers
            (customer_name, email, phone)
            VALUES ($1, $2, $3)
            RETURNING *`,
            [customer_name, email, phone || null]
        );

        res.status(201).json({
            message: "Customer added successfully!",
            customer: result.rows[0]
        });
    } catch (error) {
        console.error("Add customer error:", error.message);

        if (error.code === "23505") {
            return res.status(409).json({
                message: "Email already exists"
            });
        }

        res.status(500).json({ message: "Server error" });
    }
});

/**
 * @swagger
 * /api/customers/{id}:
 *   get:
 *     summary: Get customer by ID
 *     tags: [Customers]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: integer
 *     responses:
 *       200:
 *         description: Customer fetched successfully
 *       404:
 *         description: Customer not found
 *
 *   put:
 *     summary: Update customer (Admin only)
 *     tags: [Customers]
 *     security:
 *       - BearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: integer
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - customer_name
 *               - email
 *             properties:
 *               customer_name:
 *                 type: string
 *                 example: Rahul Sharma
 *               email:
 *                 type: string
 *                 example: rahul@example.com
 *               phone:
 *                 type: string
 *                 example: "9876543210"
 *     responses:
 *       200:
 *         description: Customer updated successfully
 *       400:
 *         description: Required fields missing
 *       403:
 *         description: Admin access required
 *       404:
 *         description: Customer not found
 *       409:
 *         description: Email already exists
 *
 *   delete:
 *     summary: Delete customer (Admin only)
 *     tags: [Customers]
 *     security:
 *       - BearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: integer
 *     responses:
 *       200:
 *         description: Customer deleted successfully
 *       403:
 *         description: Admin access required
 *       404:
 *         description: Customer not found
 *       409:
 *         description: Customer has linked orders
 */
router.get("/:id", async (req, res) => {
    const { id } = req.params;

    try {
        const result = await pool.query(
            "SELECT * FROM customers WHERE customer_id = $1",
            [id]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({
                message: "Customer not found"
            });
        }

        res.status(200).json({
            message: "Customer fetched successfully!",
            customer: result.rows[0]
        });
    } catch (error) {
        console.error("Get customer error:", error.message);
        res.status(500).json({ message: "Server error" });
    }
});

router.put("/:id", roleMiddleware("admin"), async (req, res) => {
    const { id } = req.params;
    const { customer_name, email, phone } = req.body;

    if (!customer_name || !email) {
        return res.status(400).json({
            message: "Customer name and email are required"
        });
    }

    try {
        const result = await pool.query(
            `UPDATE customers
             SET customer_name = $1,
                 email = $2,
                 phone = $3
             WHERE customer_id = $4
             RETURNING *`,
            [customer_name, email, phone || null, id]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({
                message: "Customer not found"
            });
        }

        res.status(200).json({
            message: "Customer updated successfully!",
            customer: result.rows[0]
        });
    } catch (error) {
        console.error("Update customer error:", error.message);

        if (error.code === "23505") {
            return res.status(409).json({
                message: "Email already exists"
            });
        }

        res.status(500).json({ message: "Server error" });
    }
});

router.delete("/:id", roleMiddleware("admin"), async (req, res) => {
    const { id } = req.params;

    try {
        const result = await pool.query(
            `DELETE FROM customers
             WHERE customer_id = $1
             RETURNING *`,
            [id]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({
                message: "Customer not found"
            });
        }

        res.status(200).json({
            message: "Customer deleted successfully!",
            customer: result.rows[0]
        });
    } catch (error) {
        console.error("Delete customer error:", error.message);

        if (error.code === "23503") {
            return res.status(409).json({
                message: "Customer cannot be deleted because orders are linked to this customer"
            });
        }

        res.status(500).json({ message: "Server error" });
    }
});

module.exports = router;

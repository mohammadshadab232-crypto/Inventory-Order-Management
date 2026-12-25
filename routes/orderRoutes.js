
const express = require("express");
const router = express.Router();
const pool = require("../db");
const roleMiddleware = require("../middleware/roleMiddleware");

console.log("Order routes loaded successfully!");

/**
 * @swagger
 * tags:
 *   name: Orders
 *   description: Order management APIs
 */

/**
 * @swagger
 * /api/orders:
 *   get:
 *     summary: Fetch all orders
 *     tags: [Orders]
 *     responses:
 *       200:
 *         description: Orders fetched successfully
 *       500:
 *         description: Server error
 *
 *   post:
 *     summary: Create a new order (Admin only)
 *     tags: [Orders]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - customer_id
 *             properties:
 *               customer_id:
 *                 type: integer
 *                 example: 1
 *               order_status:
 *                 type: string
 *                 enum: [Pending, Completed, Processing]
 *                 example: Pending
 *     responses:
 *       201:
 *         description: Order created successfully
 *       400:
 *         description: Invalid order data
 *       403:
 *         description: Admin access required
 *       404:
 *         description: Customer not found
 *       500:
 *         description: Server error
 */

/**
 * @swagger
 * /api/orders/{id}:
 *   get:
 *     summary: Fetch order by ID
 *     tags: [Orders]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: integer
 *     responses:
 *       200:
 *         description: Order fetched successfully
 *       404:
 *         description: Order not found
 *
 *   put:
 *     summary: Update order status (Admin only)
 *     tags: [Orders]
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
 *               - order_status
 *             properties:
 *               order_status:
 *                 type: string
 *                 enum: [Pending, Completed, Processing]
 *                 example: Completed
 *     responses:
 *       200:
 *         description: Order status updated successfully
 *       400:
 *         description: Invalid order status
 *       403:
 *         description: Admin access required
 *       404:
 *         description: Order not found
 *
 *   delete:
 *     summary: Delete an order (Admin only)
 *     tags: [Orders]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: integer
 *     responses:
 *       200:
 *         description: Order deleted successfully
 *       403:
 *         description: Admin access required
 *       404:
 *         description: Order not found
 *       409:
 *         description: Order has linked order items
 */

// GET: Fetch all orders
router.get("/", async (req, res) => {
    try {
        const result = await pool.query(`
            SELECT
                orders.*,
                customers.customer_name,
                customers.email
            FROM orders
            LEFT JOIN customers
            ON orders.customer_id = customers.customer_id
            ORDER BY orders.order_id
        `);

        res.status(200).json({
            message: "Orders fetched successfully!",
            orders: result.rows
        });

    } catch (error) {
        console.error("Get orders error:", error.message);

        res.status(500).json({
            message: "Server error"
        });
    }
});

// POST: Create a new order (Admin only)
router.post("/", roleMiddleware("admin"), async (req, res) => {
    const { customer_id, order_status } = req.body;

    if (
        !Number.isInteger(Number(customer_id)) ||
        Number(customer_id) <= 0
    ) {
        return res.status(400).json({
            message: "Valid customer ID is required"
        });
    }

    const allowedStatuses = [
        "Pending",
        "Completed",
        "Processing"
    ];

    const status = order_status || "Pending";

    if (!allowedStatuses.includes(status)) {
        return res.status(400).json({
            message: "Invalid order status"
        });
    }

    try {
        const customerResult = await pool.query(
            "SELECT customer_id FROM customers WHERE customer_id = $1",
            [customer_id]
        );

        if (customerResult.rows.length === 0) {
            return res.status(404).json({
                message: "Customer not found"
            });
        }

        const result = await pool.query(
            `INSERT INTO orders
             (customer_id, total_amount, order_status)
             VALUES ($1, 0, $2)
             RETURNING *`,
            [customer_id, status]
        );

        res.status(201).json({
            message: "Order created successfully!",
            order: result.rows[0]
        });

    } catch (error) {
        console.error("Create order error:", error.message);

        res.status(500).json({
            message: "Server error"
        });
    }
});

// GET: Fetch order by ID
router.get("/:id", async (req, res) => {
    const { id } = req.params;

    if (!Number.isInteger(Number(id)) || Number(id) <= 0) {
        return res.status(400).json({
            message: "Valid order ID is required"
        });
    }

    try {
        const result = await pool.query(`
            SELECT
                orders.*,
                customers.customer_name,
                customers.email
            FROM orders
            LEFT JOIN customers
            ON orders.customer_id = customers.customer_id
            WHERE orders.order_id = $1
        `, [id]);

        if (result.rows.length === 0) {
            return res.status(404).json({
                message: "Order not found"
            });
        }

        res.status(200).json({
            message: "Order fetched successfully!",
            order: result.rows[0]
        });

    } catch (error) {
        console.error("Get order error:", error.message);

        res.status(500).json({
            message: "Server error"
        });
    }
});

// PUT: Update order status (Admin only)
router.put("/:id", roleMiddleware("admin"), async (req, res) => {
    const { id } = req.params;
    const { order_status } = req.body;

    const allowedStatuses = [
        "Pending",
        "Completed",
        "Processing"
    ];

    if (
        !Number.isInteger(Number(id)) ||
        Number(id) <= 0 ||
        !allowedStatuses.includes(order_status)
    ) {
        return res.status(400).json({
            message: "Valid order ID and order status are required"
        });
    }

    try {
        const result = await pool.query(
            `UPDATE orders
             SET order_status = $1
             WHERE order_id = $2
             RETURNING *`,
            [order_status, id]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({
                message: "Order not found"
            });
        }

        res.status(200).json({
            message: "Order status updated successfully!",
            order: result.rows[0]
        });

    } catch (error) {
        console.error("Update order error:", error.message);

        res.status(500).json({
            message: "Server error"
        });
    }
});

// DELETE: Delete order (Admin only)
router.delete("/:id", roleMiddleware("admin"), async (req, res) => {
    const { id } = req.params;

    if (!Number.isInteger(Number(id)) || Number(id) <= 0) {
        return res.status(400).json({
            message: "Valid order ID is required"
        });
    }

    try {
        const result = await pool.query(
            `DELETE FROM orders
             WHERE order_id = $1
             RETURNING *`,
            [id]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({
                message: "Order not found"
            });
        }

        res.status(200).json({
            message: "Order deleted successfully!",
            order: result.rows[0]
        });

    } catch (error) {
        console.error("Delete order error:", error.message);

        if (error.code === "23503") {
            return res.status(409).json({
                message: "Order cannot be deleted because order items are linked to it"
            });
        }

        res.status(500).json({
            message: "Server error"
        });
    }
});

module.exports = router;

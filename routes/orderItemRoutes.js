
const express = require("express");
const router = express.Router();
const pool = require("../db");
const roleMiddleware = require("../middleware/roleMiddleware");

console.log("Order Item routes loaded successfully!");

/**
 * Recalculate order total using all its order items.
 * The order row is locked to prevent concurrent total updates.
 */
const recalculateOrderTotal = async (client, orderId) => {
    await client.query(
        `SELECT order_id
         FROM orders
         WHERE order_id = $1
         FOR UPDATE`,
        [orderId]
    );

    await client.query(
        `UPDATE orders
         SET total_amount = (
             SELECT COALESCE(SUM(quantity * price), 0)
             FROM order_items
             WHERE order_id = $1
         )
         WHERE order_id = $1`,
        [orderId]
    );
};

/**
 * @swagger
 * tags:
 *   name: Order Items
 *   description: Order item management APIs
 */

/**
 * @swagger
 * /api/order-items:
 *   get:
 *     summary: Fetch all order items
 *     tags: [Order Items]
 *     responses:
 *       200:
 *         description: Order items fetched successfully
 *       500:
 *         description: Server error
 *
 *   post:
 *     summary: Add order item (Admin only)
 *     tags: [Order Items]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - order_id
 *               - product_id
 *               - quantity
 *             properties:
 *               order_id:
 *                 type: integer
 *                 example: 1
 *               product_id:
 *                 type: integer
 *                 example: 10
 *               quantity:
 *                 type: integer
 *                 example: 2
 *     responses:
 *       201:
 *         description: Order item added, stock and total updated
 *       400:
 *         description: Invalid data or insufficient stock
 *       403:
 *         description: Admin access required
 *       404:
 *         description: Product or order not found
 *       500:
 *         description: Server error
 */

/**
 * @swagger
 * /api/order-items/order/{orderId}:
 *   get:
 *     summary: Fetch items by order ID
 *     tags: [Order Items]
 *     parameters:
 *       - in: path
 *         name: orderId
 *         required: true
 *         schema:
 *           type: integer
 *     responses:
 *       200:
 *         description: Order items fetched successfully
 *       400:
 *         description: Invalid order ID
 *       500:
 *         description: Server error
 */

/**
 * @swagger
 * /api/order-items/{id}:
 *   put:
 *     summary: Update order item quantity, stock and order total (Admin only)
 *     tags: [Order Items]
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
 *               - quantity
 *             properties:
 *               quantity:
 *                 type: integer
 *                 example: 3
 *     responses:
 *       200:
 *         description: Order item, stock and total updated
 *       400:
 *         description: Invalid quantity or insufficient stock
 *       403:
 *         description: Admin access required
 *       404:
 *         description: Order item or product not found
 *       500:
 *         description: Server error
 *
 *   delete:
 *     summary: Delete order item and restore stock (Admin only)
 *     tags: [Order Items]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: integer
 *     responses:
 *       200:
 *         description: Item deleted, stock restored and order total recalculated
 *       400:
 *         description: Invalid item ID
 *       403:
 *         description: Admin access required
 *       404:
 *         description: Order item not found
 *       500:
 *         description: Server error
 */

// GET: Fetch all order items
router.get("/", async (req, res) => {
    try {
        const result = await pool.query(`
            SELECT
                order_items.*,
                products.product_name
            FROM order_items
            LEFT JOIN products
            ON order_items.product_id = products.product_id
            ORDER BY order_items.item_id
        `);

        res.status(200).json({
            message: "Order items fetched successfully!",
            orderItems: result.rows
        });

    } catch (error) {
        console.error("Get order items error:", error.message);

        res.status(500).json({
            message: "Server error"
        });
    }
});

// GET: Fetch items by order ID
router.get("/order/:orderId", async (req, res) => {
    const { orderId } = req.params;

    if (
        !Number.isInteger(Number(orderId)) ||
        Number(orderId) <= 0
    ) {
        return res.status(400).json({
            message: "Valid order ID is required"
        });
    }

    try {
        const result = await pool.query(
            `SELECT * FROM order_items
             WHERE order_id = $1
             ORDER BY item_id`,
            [orderId]
        );

        res.status(200).json({
            message: "Order items fetched successfully!",
            orderItems: result.rows
        });

    } catch (error) {
        console.error("Get order items error:", error.message);

        res.status(500).json({
            message: "Server error"
        });
    }
});

// POST: Add order item (Admin only)
router.post("/", roleMiddleware("admin"), async (req, res) => {
    const { order_id, product_id, quantity } = req.body;

    if (
        !Number.isInteger(Number(order_id)) ||
        Number(order_id) <= 0 ||
        !Number.isInteger(Number(product_id)) ||
        Number(product_id) <= 0 ||
        !Number.isInteger(Number(quantity)) ||
        Number(quantity) <= 0
    ) {
        return res.status(400).json({
            message: "Valid order ID, product ID and quantity are required"
        });
    }

    const client = await pool.connect();
    let transactionStarted = false;

    try {
        await client.query("BEGIN");
        transactionStarted = true;

        // Check and lock product
        const productResult = await client.query(
            `SELECT * FROM products
             WHERE product_id = $1
             FOR UPDATE`,
            [product_id]
        );

        if (productResult.rows.length === 0) {
            await client.query("ROLLBACK");
            transactionStarted = false;

            return res.status(404).json({
                message: "Product not found"
            });
        }

        const product = productResult.rows[0];

        if (Number(product.quantity) < Number(quantity)) {
            await client.query("ROLLBACK");
            transactionStarted = false;

            return res.status(400).json({
                message: "Insufficient stock"
            });
        }

        // Check and lock order
        const orderResult = await client.query(
            `SELECT order_id
             FROM orders
             WHERE order_id = $1
             FOR UPDATE`,
            [order_id]
        );

        if (orderResult.rows.length === 0) {
            await client.query("ROLLBACK");
            transactionStarted = false;

            return res.status(404).json({
                message: "Order not found"
            });
        }

        // Insert order item
        const itemResult = await client.query(
            `INSERT INTO order_items
             (order_id, product_id, quantity, price)
             VALUES ($1, $2, $3, $4)
             RETURNING *`,
            [order_id, product_id, quantity, product.price]
        );

        // Deduct product stock
        await client.query(
            `UPDATE products
             SET quantity = quantity - $1
             WHERE product_id = $2`,
            [quantity, product_id]
        );

        // Recalculate order total
        await recalculateOrderTotal(client, order_id);

        await client.query("COMMIT");
        transactionStarted = false;

        res.status(201).json({
            message: "Order item added, stock and total updated successfully!",
            orderItem: itemResult.rows[0]
        });

    } catch (error) {
        if (transactionStarted) {
            await client.query("ROLLBACK");
        }

        console.error("Add order item error:", error.message);

        res.status(500).json({
            message: "Server error"
        });

    } finally {
        client.release();
    }
});

// PUT: Update order item, stock and total (Admin only)
router.put("/:id", roleMiddleware("admin"), async (req, res) => {
    const { id } = req.params;
    const { quantity } = req.body;

    if (
        !Number.isInteger(Number(id)) ||
        Number(id) <= 0 ||
        !Number.isInteger(Number(quantity)) ||
        Number(quantity) <= 0
    ) {
        return res.status(400).json({
            message: "Valid item ID and quantity are required"
        });
    }

    const client = await pool.connect();
    let transactionStarted = false;

    try {
        await client.query("BEGIN");
        transactionStarted = true;

        // Lock order item
        const itemResult = await client.query(
            `SELECT * FROM order_items
             WHERE item_id = $1
             FOR UPDATE`,
            [id]
        );

        if (itemResult.rows.length === 0) {
            await client.query("ROLLBACK");
            transactionStarted = false;

            return res.status(404).json({
                message: "Order item not found"
            });
        }

        const item = itemResult.rows[0];

        const oldQuantity = Number(item.quantity);
        const newQuantity = Number(quantity);
        const difference = newQuantity - oldQuantity;

        // Lock product
        const productResult = await client.query(
            `SELECT * FROM products
             WHERE product_id = $1
             FOR UPDATE`,
            [item.product_id]
        );

        if (productResult.rows.length === 0) {
            await client.query("ROLLBACK");
            transactionStarted = false;

            return res.status(404).json({
                message: "Product not found"
            });
        }

        const product = productResult.rows[0];

        // Check available stock
        if (
            difference > 0 &&
            Number(product.quantity) < difference
        ) {
            await client.query("ROLLBACK");
            transactionStarted = false;

            return res.status(400).json({
                message: "Insufficient stock"
            });
        }

        // Adjust product stock
        await client.query(
            `UPDATE products
             SET quantity = quantity - $1
             WHERE product_id = $2`,
            [difference, item.product_id]
        );

        // Update order item quantity
        const updatedResult = await client.query(
            `UPDATE order_items
             SET quantity = $1
             WHERE item_id = $2
             RETURNING *`,
            [newQuantity, id]
        );

        // Recalculate order total
        await recalculateOrderTotal(client, item.order_id);

        await client.query("COMMIT");
        transactionStarted = false;

        res.status(200).json({
            message: "Order item, stock and total updated successfully!",
            orderItem: updatedResult.rows[0]
        });

    } catch (error) {
        if (transactionStarted) {
            await client.query("ROLLBACK");
        }

        console.error("Update order item error:", error.message);

        res.status(500).json({
            message: "Server error"
        });

    } finally {
        client.release();
    }
});

// DELETE: Delete order item and restore stock (Admin only)
router.delete("/:id", roleMiddleware("admin"), async (req, res) => {
    const { id } = req.params;

    if (
        !Number.isInteger(Number(id)) ||
        Number(id) <= 0
    ) {
        return res.status(400).json({
            message: "Valid item ID is required"
        });
    }

    const client = await pool.connect();
    let transactionStarted = false;

    try {
        await client.query("BEGIN");
        transactionStarted = true;

        // Lock order item
        const itemResult = await client.query(
            `SELECT * FROM order_items
             WHERE item_id = $1
             FOR UPDATE`,
            [id]
        );

        if (itemResult.rows.length === 0) {
            await client.query("ROLLBACK");
            transactionStarted = false;

            return res.status(404).json({
                message: "Order item not found"
            });
        }

        const item = itemResult.rows[0];

        // Restore product stock
        await client.query(
            `UPDATE products
             SET quantity = quantity + $1
             WHERE product_id = $2`,
            [item.quantity, item.product_id]
        );

        // Delete order item
        await client.query(
            `DELETE FROM order_items
             WHERE item_id = $1`,
            [id]
        );

        // Recalculate order total
        await recalculateOrderTotal(client, item.order_id);

        await client.query("COMMIT");
        transactionStarted = false;

        res.status(200).json({
            message: "Order item deleted, stock restored and total updated successfully!",
            orderItem: item
        });

    } catch (error) {
        if (transactionStarted) {
            await client.query("ROLLBACK");
        }

        console.error("Delete order item error:", error.message);

        res.status(500).json({
            message: "Server error"
        });

    } finally {
        client.release();
    }
});

module.exports = router;

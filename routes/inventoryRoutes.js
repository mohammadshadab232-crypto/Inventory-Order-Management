
const express = require("express");
const router = express.Router();
const pool = require("../db");
const roleMiddleware = require("../middleware/roleMiddleware");

console.log("Inventory routes loaded successfully!");

/**
 * @swagger
 * tags:
 *   name: Inventory
 *   description: Inventory stock management APIs
 */

/**
 * @swagger
 * /api/inventory/movements:
 *   post:
 *     summary: Add or reduce product stock (Admin only)
 *     tags: [Inventory]
 *     security:
 *       - BearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - product_id
 *               - movement_type
 *               - quantity
 *             properties:
 *               product_id:
 *                 type: integer
 *                 example: 10
 *               movement_type:
 *                 type: string
 *                 enum: [IN, OUT]
 *                 example: IN
 *               quantity:
 *                 type: integer
 *                 example: 5
 *               reason:
 *                 type: string
 *                 example: New stock received
 *     responses:
 *       201:
 *         description: Inventory updated successfully
 *       400:
 *         description: Invalid data or insufficient stock
 *       401:
 *         description: Authentication required
 *       403:
 *         description: Admin access required
 *       404:
 *         description: Product not found
 *       500:
 *         description: Server error
 *
 *   get:
 *     summary: Fetch all inventory movements
 *     tags: [Inventory]
 *     security:
 *       - BearerAuth: []
 *     responses:
 *       200:
 *         description: Inventory movements fetched successfully
 *       401:
 *         description: Authentication required
 *       500:
 *         description: Server error
 */

// POST: Add or reduce product stock (Admin only)
router.post(
    "/movements",
    roleMiddleware("admin"),
    async (req, res) => {
        const { product_id, movement_type, quantity, reason } = req.body;

        if (
            !Number.isInteger(Number(product_id)) ||
            Number(product_id) <= 0 ||
            !["IN", "OUT"].includes(movement_type) ||
            !Number.isInteger(Number(quantity)) ||
            Number(quantity) <= 0
        ) {
            return res.status(400).json({
                message: "Invalid product ID, movement type or quantity"
            });
        }

        let client;

        try {
            client = await pool.connect();
            await client.query("BEGIN");

            let result;

            if (movement_type === "IN") {
                result = await client.query(
                    `UPDATE products
                     SET quantity = quantity + $1
                     WHERE product_id = $2
                     RETURNING *`,
                    [quantity, product_id]
                );
            } else {
                result = await client.query(
                    `UPDATE products
                     SET quantity = quantity - $1
                     WHERE product_id = $2
                     AND quantity >= $1
                     RETURNING *`,
                    [quantity, product_id]
                );
            }

            if (result.rows.length === 0) {
                const product = await client.query(
                    "SELECT product_id FROM products WHERE product_id = $1",
                    [product_id]
                );

                await client.query("ROLLBACK");

                if (product.rows.length === 0) {
                    return res.status(404).json({
                        message: "Product not found"
                    });
                }

                return res.status(400).json({
                    message: "Insufficient stock"
                });
            }

            const movement = await client.query(
                `INSERT INTO inventory_movements
                 (product_id, movement_type, quantity, reason)
                 VALUES ($1, $2, $3, $4)
                 RETURNING *`,
                [product_id, movement_type, quantity, reason || null]
            );

            await client.query("COMMIT");

            res.status(201).json({
                message: "Inventory updated successfully!",
                product: result.rows[0],
                movement: movement.rows[0]
            });

        } catch (error) {
            if (client) {
                await client.query("ROLLBACK");
            }

            console.error(error.message);

            res.status(500).json({
                message: "Server error"
            });

        } finally {
            if (client) {
                client.release();
            }
        }
    }
);

// GET: Fetch all inventory movements (Admin and User)
router.get("/movements", async (req, res) => {
    try {
        const result = await pool.query(`
            SELECT
                inventory_movements.*,
                products.product_name
            FROM inventory_movements
            INNER JOIN products
            ON inventory_movements.product_id = products.product_id
            ORDER BY inventory_movements.created_at DESC
        `);

        res.status(200).json({
            message: "Inventory movements fetched successfully!",
            movements: result.rows
        });

    } catch (error) {
        console.error(error.message);

        res.status(500).json({
            message: "Server error"
        });
    }
});

module.exports = router;

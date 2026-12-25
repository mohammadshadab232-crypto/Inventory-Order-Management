
const express = require("express");
const router = express.Router();
const pool = require("../db");
const roleMiddleware = require("../middleware/roleMiddleware");

console.log("Product routes loaded successfully!");

/**
 * @swagger
 * tags:
 *   name: Products
 *   description: Product management APIs
 */

/**
 * @swagger
 * /api/products:
 *   get:
 *     summary: Get all products
 *     tags: [Products]
 *     security:
 *       - BearerAuth: []
 *     responses:
 *       200:
 *         description: Products fetched successfully
 *       401:
 *         description: Authentication required
 */
router.get("/", async (req, res) => {
    try {
        const result = await pool.query(
            "SELECT * FROM products ORDER BY product_id"
        );

        res.status(200).json({
            message: "Products fetched successfully!",
            products: result.rows
        });
    } catch (error) {
        console.error(error.message);
        res.status(500).json({ message: "Server error" });
    }
});

/**
 * @swagger
 * /api/products/search:
 *   get:
 *     summary: Search products by name
 *     tags: [Products]
 *     security:
 *       - BearerAuth: []
 *     parameters:
 *       - in: query
 *         name: name
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Search completed successfully
 *       400:
 *         description: Product name is required
 */
router.get("/search", async (req, res) => {
    try {
        const { name } = req.query;

        if (!name) {
            return res.status(400).json({
                message: "Product name is required"
            });
        }

        const result = await pool.query(
            `SELECT * FROM products
             WHERE product_name ILIKE $1
             ORDER BY product_id`,
            [`%${name}%`]
        );

        res.status(200).json({
            message: "Search completed successfully!",
            products: result.rows
        });
    } catch (error) {
        console.error(error.message);
        res.status(500).json({ message: "Server error" });
    }
});

/**
 * @swagger
 * /api/products:
 *   post:
 *     summary: Add a new product (Admin only)
 *     tags: [Products]
 *     security:
 *       - BearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - product_name
 *               - price
 *               - sku
 *             properties:
 *               product_name:
 *                 type: string
 *                 example: Laptop
 *               price:
 *                 type: number
 *                 example: 55000
 *               quantity:
 *                 type: integer
 *                 example: 10
 *               category:
 *                 type: string
 *                 example: Electronics
 *               sku:
 *                 type: string
 *                 example: LAP-100
 *     responses:
 *       201:
 *         description: Product added successfully
 *       400:
 *         description: Invalid product data
 *       403:
 *         description: Admin permission required
 *       409:
 *         description: SKU already exists
 */
router.post("/", roleMiddleware("admin"), async (req, res) => {
    try {
        const { product_name, price, quantity, category, sku } = req.body;

        if (
            typeof product_name !== "string" ||
            product_name.trim() === "" ||
            price === undefined ||
            !Number.isFinite(Number(price)) ||
            Number(price) <= 0 ||
            typeof sku !== "string" ||
            sku.trim() === "" ||
            (quantity !== undefined &&
                (!Number.isInteger(Number(quantity)) ||
                    Number(quantity) < 0))
        ) {
            return res.status(400).json({
                message: "Invalid product data. Check name, price, quantity and SKU."
            });
        }

        const result = await pool.query(
            `INSERT INTO products
            (product_name, price, quantity, category, sku)
            VALUES ($1, $2, $3, $4, $5)
            RETURNING *`,
            [product_name.trim(), Number(price), quantity ?? 0, category || null, sku.trim()]
        );

        res.status(201).json({
            message: "Product added successfully!",
            product: result.rows[0]
        });
    } catch (error) {
        console.error(error.message);

        if (error.code === "23505") {
            return res.status(409).json({
                message: "SKU already exists"
            });
        }

        res.status(500).json({ message: "Server error" });
    }
});

/**
 * @swagger
 * /api/products/{id}:
 *   put:
 *     summary: Update a product (Admin only)
 *     tags: [Products]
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
 *             properties:
 *               product_name:
 *                 type: string
 *               price:
 *                 type: number
 *               quantity:
 *                 type: integer
 *               category:
 *                 type: string
 *     responses:
 *       200:
 *         description: Product updated successfully
 *       400:
 *         description: Invalid product data
 *       403:
 *         description: Admin permission required
 *       404:
 *         description: Product not found
 */
router.put("/:id", roleMiddleware("admin"), async (req, res) => {
    try {
        const { id } = req.params;
        const { product_name, price, quantity, category } = req.body;

        if (!Number.isInteger(Number(id)) || Number(id) <= 0) {
            return res.status(400).json({
                message: "Invalid product ID"
            });
        }

        if (
            typeof product_name !== "string" ||
            product_name.trim() === "" ||
            price === undefined ||
            quantity === undefined
        ) {
            return res.status(400).json({
                message: "Product name, price and quantity are required"
            });
        }

        if (!Number.isFinite(Number(price)) || Number(price) <= 0) {
            return res.status(400).json({
                message: "Price must be a valid positive number"
            });
        }

        if (!Number.isInteger(Number(quantity)) || Number(quantity) < 0) {
            return res.status(400).json({
                message: "Quantity must be zero or a positive whole number"
            });
        }

        const result = await pool.query(
            `UPDATE products
             SET product_name = $1,
                 price = $2,
                 quantity = $3,
                 category = $4
             WHERE product_id = $5
             RETURNING *`,
            [product_name.trim(), Number(price), Number(quantity), category || null, id]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({
                message: "Product not found"
            });
        }

        res.status(200).json({
            message: "Product updated successfully!",
            product: result.rows[0]
        });
    } catch (error) {
        console.error(error.message);
        res.status(500).json({ message: "Server error" });
    }
});

/**
 * @swagger
 * /api/products/{id}:
 *   delete:
 *     summary: Delete a product (Admin only)
 *     tags: [Products]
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
 *         description: Product deleted successfully
 *       403:
 *         description: Admin permission required
 *       404:
 *         description: Product not found
 *       409:
 *         description: Product is used in an order
 */
router.delete("/:id", roleMiddleware("admin"), async (req, res) => {
    try {
        const { id } = req.params;

        if (!Number.isInteger(Number(id)) || Number(id) <= 0) {
            return res.status(400).json({
                message: "Invalid product ID"
            });
        }

        const result = await pool.query(
            `DELETE FROM products
             WHERE product_id = $1
             RETURNING *`,
            [id]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({
                message: "Product not found"
            });
        }

        res.status(200).json({
            message: "Product deleted successfully!",
            product: result.rows[0]
        });
    } catch (error) {
        console.error(error.message);

        if (error.code === "23503") {
            return res.status(409).json({
                message: "Cannot delete product because it is used in an order"
            });
        }

        res.status(500).json({ message: "Server error" });
    }
});

/**
 * @swagger
 * /api/products/category/{category}:
 *   get:
 *     summary: Filter products by category
 *     tags: [Products]
 *     security:
 *       - BearerAuth: []
 *     parameters:
 *       - in: path
 *         name: category
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Products filtered successfully
 */
router.get("/category/:category", async (req, res) => {
    try {
        const { category } = req.params;

        const result = await pool.query(
            `SELECT * FROM products
             WHERE category ILIKE $1
             ORDER BY product_id`,
            [category]
        );

        res.status(200).json({
            message: "Products filtered successfully!",
            products: result.rows
        });
    } catch (error) {
        console.error(error.message);
        res.status(500).json({ message: "Server error" });
    }
});

/**
 * @swagger
 * /api/products/pagination:
 *   get:
 *     summary: Get products with pagination
 *     tags: [Products]
 *     security:
 *       - BearerAuth: []
 *     parameters:
 *       - in: query
 *         name: page
 *         schema:
 *           type: integer
 *           default: 1
 *       - in: query
 *         name: limit
 *         schema:
 *           type: integer
 *           default: 3
 *     responses:
 *       200:
 *         description: Paginated products
 */
router.get("/pagination", async (req, res) => {
    try {
        const page = Math.max(1, parseInt(req.query.page) || 1);
        const limit = Math.min(100, Math.max(1, parseInt(req.query.limit) || 3));
        const offset = (page - 1) * limit;

        const result = await pool.query(
            `SELECT * FROM products
             ORDER BY product_id
             LIMIT $1 OFFSET $2`,
            [limit, offset]
        );

        const countResult = await pool.query(
            "SELECT COUNT(*) FROM products"
        );

        res.status(200).json({
            message: "Products fetched successfully!",
            currentPage: page,
            limit,
            totalProducts: Number(countResult.rows[0].count),
            products: result.rows
        });
    } catch (error) {
        console.error(error.message);
        res.status(500).json({ message: "Server error" });
    }
});

/**
 * @swagger
 * /api/products/sort:
 *   get:
 *     summary: Sort products by price
 *     tags: [Products]
 *     security:
 *       - BearerAuth: []
 *     parameters:
 *       - in: query
 *         name: order
 *         schema:
 *           type: string
 *           enum: [asc, desc]
 *           default: asc
 *     responses:
 *       200:
 *         description: Products sorted successfully
 */
router.get("/sort", async (req, res) => {
    try {
        const order = req.query.order === "desc" ? "DESC" : "ASC";

        const result = await pool.query(
            `SELECT * FROM products
             ORDER BY price ${order}, product_id ASC`
        );

        res.status(200).json({
            message: "Products sorted successfully!",
            sortOrder: order,
            products: result.rows
        });
    } catch (error) {
        console.error(error.message);
        res.status(500).json({ message: "Server error" });
    }
});

/**
 * @swagger
 * /api/products/low-stock:
 *   get:
 *     summary: Get low stock products
 *     tags: [Products]
 *     security:
 *       - BearerAuth: []
 *     responses:
 *       200:
 *         description: Low stock products fetched successfully
 */
router.get("/low-stock", async (req, res) => {
    try {
        const result = await pool.query(
            `SELECT * FROM products
             WHERE quantity <= 10
             ORDER BY quantity ASC`
        );

        res.status(200).json({
            message: "Low stock products fetched successfully!",
            products: result.rows
        });
    } catch (error) {
        console.error(error.message);
        res.status(500).json({ message: "Server error" });
    }
});

module.exports = router;

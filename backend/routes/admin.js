
const express = require("express");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const router = express.Router();
const db = require("../database");
const authenticateAdmin = require("../middleware/auth");

// ADMIN LOGIN
router.post("/login", async (req, res) => {
    const { username, password } = req.body;

    if (!username || !password) {
        return res.status(400).json({
            success: false,
            message: "Username and password are required."
        });
    }

    const adminUsername = process.env.ADMIN_USERNAME;
    const adminPassword = process.env.ADMIN_PASSWORD;

    if (
        username !== adminUsername ||
        password !== adminPassword
    ) {
        return res.status(401).json({
            success: false,
            message: "Invalid username or password."
        });
    }

    const token = jwt.sign(
        { username, role: "admin" },
        process.env.JWT_SECRET,
        { expiresIn: "2h" }
    );

    res.json({
        success: true,
        message: "Admin login successful!",
        token
    });
});

// ADD PRODUCT
router.post("/products", authenticateAdmin, (req, res) => {
    const { name, category, description, price, stock, image } = req.body;

    if (
        !name?.trim() ||
        !category?.trim() ||
        !Number.isFinite(Number(price)) ||
        Number(price) < 0 ||
        !Number.isInteger(Number(stock ?? 0)) ||
        Number(stock ?? 0) < 0
    ) {
        return res.status(400).json({
            success: false,
            message: "Please provide valid product details."
        });
    }

    const result = db.prepare(`
        INSERT INTO products
        (name, category, description, price, stock, image)
        VALUES (?, ?, ?, ?, ?, ?)
    `).run(
        name.trim(),
        category.trim(),
        description || "",
        Number(price),
        Number(stock ?? 0),
        image || ""
    );

    res.status(201).json({
        success: true,
        message: "Product added successfully!",
        productId: result.lastInsertRowid
    });
});

// EDIT PRODUCT
router.put("/products/:id", authenticateAdmin, (req, res) => {
    const { name, category, description, price, stock, image } = req.body;

    if (
        !name?.trim() ||
        !category?.trim() ||
        !Number.isFinite(Number(price)) ||
        Number(price) < 0 ||
        !Number.isInteger(Number(stock)) ||
        Number(stock) < 0
    ) {
        return res.status(400).json({
            success: false,
            message: "Please provide valid product details."
        });
    }

    const result = db.prepare(`
        UPDATE products
        SET name = ?, category = ?, description = ?,
            price = ?, stock = ?, image = ?
        WHERE id = ?
    `).run(
        name.trim(),
        category.trim(),
        description || "",
        Number(price),
        Number(stock),
        image || "",
        req.params.id
    );

    if (!result.changes) {
        return res.status(404).json({
            success: false,
            message: "Product not found."
        });
    }

    res.json({
        success: true,
        message: "Product updated successfully!"
    });
});

// DELETE PRODUCT
router.delete("/products/:id", authenticateAdmin, (req, res) => {
    const result = db.prepare(
        "DELETE FROM products WHERE id = ?"
    ).run(req.params.id);

    if (!result.changes) {
        return res.status(404).json({
            success: false,
            message: "Product not found."
        });
    }

    res.json({
        success: true,
        message: "Product deleted successfully!"
    });
});

// GET ALL PRODUCTS IN ADMIN
router.get("/products", authenticateAdmin, (req, res) => {
    const products = db.prepare(
        "SELECT * FROM products ORDER BY created_at DESC"
    ).all();

    res.json({ success: true, products });
});

module.exports = router;

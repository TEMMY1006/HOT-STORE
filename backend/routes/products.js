
const express = require("express");
const router = express.Router();
const db = require("../database");

// Get all products
router.get("/", (req, res) => {
    const products = db.prepare(
        "SELECT * FROM products ORDER BY created_at DESC"
    ).all();

    res.json({
        success: true,
        products
    });
});

// Get one product
router.get("/:id", (req, res) => {
    const product = db.prepare(
        "SELECT * FROM products WHERE id = ?"
    ).get(req.params.id);

    if (!product) {
        return res.status(404).json({
            success: false,
            message: "Product not found"
        });
    }

    res.json({
        success: true,
        product
    });
});

module.exports = router;

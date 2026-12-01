
const express = require("express");
const router = express.Router();
const db = require("../database");
const authenticateAdmin = require("../middleware/auth");

// Delivery fee
const DELIVERY_FEE = 2500;

// Generate unique order reference
function generateReference() {
    return "HOT-" + Date.now() + "-" +
        Math.random().toString(36).substring(2, 8).toUpperCase();
}

// CREATE CUSTOMER ORDER
router.post("/", (req, res) => {
    try {
        const { customer, email, phone, address, items } = req.body;

        // Validate customer details
        if (
            typeof customer !== "string" || !customer.trim() ||
            typeof email !== "string" || !email.trim() ||
            typeof phone !== "string" || !phone.trim() ||
            typeof address !== "string" || !address.trim()
        ) {
            return res.status(400).json({
                success: false,
                message: "Please complete all customer details."
            });
        }

        // Validate shopping cart
        if (!Array.isArray(items) || items.length === 0) {
            return res.status(400).json({
                success: false,
                message: "Your shopping bag is empty."
            });
        }

        if (items.length > 50) {
            return res.status(400).json({
                success: false,
                message: "Too many different products in one order."
            });
        }

        // Combine duplicate product IDs and validate quantities
        const quantities = new Map();

        for (const item of items) {
            const id = Number(item.id);
            const quantity = Number(item.quantity);

            if (
                !Number.isSafeInteger(id) || id < 1 ||
                !Number.isSafeInteger(quantity) || quantity < 1
            ) {
                return res.status(400).json({
                    success: false,
                    message: "Invalid product or quantity."
                });
            }

            quantities.set(
                id,
                (quantities.get(id) || 0) + quantity
            );
        }

        // Fetch actual prices and stock from database
        const orderItems = [];
        let subtotal = 0;

        for (const [id, quantity] of quantities) {
            const product = db.prepare(`
                SELECT id, name, price, stock
                FROM products
                WHERE id = ?
            `).get(id);

            if (!product) {
                return res.status(404).json({
                    success: false,
                    message: "A selected product was not found."
                });
            }

            if (product.stock < quantity) {
                return res.status(400).json({
                    success: false,
                    message: `${product.name} has insufficient stock.`
                });
            }

            orderItems.push({
                productId: product.id,
                quantity,
                price: product.price
            });

            subtotal += product.price * quantity;
        }

        const amount = subtotal + DELIVERY_FEE;
        const reference = generateReference();

        // Save order and customer in a database transaction
        const createOrder = db.transaction(() => {

            // Save or update customer
            db.prepare(`
                INSERT INTO customers (name, email, phone)
                VALUES (?, ?, ?)
                ON CONFLICT(email) DO UPDATE SET
                    name = excluded.name,
                    phone = excluded.phone
            `).run(
                customer.trim(),
                email.trim().toLowerCase(),
                phone.trim()
            );

            const savedCustomer = db.prepare(`
                SELECT id FROM customers WHERE email = ?
            `).get(email.trim().toLowerCase());

            // Save order
            const orderResult = db.prepare(`
                INSERT INTO orders (
                    customer_id,
                    reference,
                    amount,
                    payment_status,
                    order_status
                )
                VALUES (?, ?, ?, 'pending', 'pending')
            `).run(
                savedCustomer.id,
                reference,
                amount
            );

            // Save order items
            const insertItem = db.prepare(`
                INSERT INTO order_items (
                    order_id,
                    product_id,
                    quantity,
                    price
                )
                VALUES (?, ?, ?, ?)
            `);

            for (const item of orderItems) {
                insertItem.run(
                    orderResult.lastInsertRowid,
                    item.productId,
                    item.quantity,
                    item.price
                );
            }

            return orderResult.lastInsertRowid;
        });

        const orderId = createOrder();

        res.status(201).json({
            success: true,
            message: "Order created successfully.",
            orderId,
            reference,
            subtotal,
            shipping: DELIVERY_FEE,
            amount,
            paymentStatus: "pending",
            orderStatus: "pending"
        });

    } catch (error) {
        console.error("Create order error:", error);

        res.status(500).json({
            success: false,
            message: "Unable to create your order."
        });
    }
});


// GET ALL ORDERS - ADMIN ONLY
router.get("/", authenticateAdmin, (req, res) => {
    try {
        const orders = db.prepare(`
            SELECT
                orders.id,
                orders.reference,
                orders.amount,
                orders.payment_status,
                orders.order_status,
                orders.created_at,
                customers.name AS customer_name,
                customers.email AS customer_email,
                customers.phone AS customer_phone
            FROM orders
            LEFT JOIN customers
                ON orders.customer_id = customers.id
            ORDER BY orders.created_at DESC
        `).all();

        res.json({
            success: true,
            count: orders.length,
            orders
        });

    } catch (error) {
        console.error("Get orders error:", error);

        res.status(500).json({
            success: false,
            message: "Unable to retrieve orders."
        });
    }
});


// GET SINGLE ORDER - ADMIN ONLY
router.get("/:id", authenticateAdmin, (req, res) => {
    try {
        const orderId = Number(req.params.id);

        if (!Number.isSafeInteger(orderId) || orderId < 1) {
            return res.status(400).json({
                success: false,
                message: "Invalid order ID."
            });
        }

        const order = db.prepare(`
            SELECT
                orders.*,
                customers.name AS customer_name,
                customers.email AS customer_email,
                customers.phone AS customer_phone
            FROM orders
            LEFT JOIN customers
                ON orders.customer_id = customers.id
            WHERE orders.id = ?
        `).get(orderId);

        if (!order) {
            return res.status(404).json({
                success: false,
                message: "Order not found."
            });
        }

        const items = db.prepare(`
            SELECT
                order_items.quantity,
                order_items.price,
                products.name AS product_name,
                products.image AS product_image
            FROM order_items
            LEFT JOIN products
                ON order_items.product_id = products.id
            WHERE order_items.order_id = ?
        `).all(orderId);

        res.json({
            success: true,
            order,
            items
        });

    } catch (error) {
        console.error("Get single order error:", error);

        res.status(500).json({
            success: false,
            message: "Unable to retrieve order details."
        });
    }
});


// UPDATE ORDER STATUS - ADMIN ONLY
router.patch("/:id/status", authenticateAdmin, (req, res) => {
    try {
        const orderId = Number(req.params.id);
        const { status } = req.body;

        const allowedStatuses = [
            "pending",
            "processing",
            "shipped",
            "delivered",
            "cancelled"
        ];

        if (!Number.isSafeInteger(orderId) || orderId < 1) {
            return res.status(400).json({
                success: false,
                message: "Invalid order ID."
            });
        }

        if (!allowedStatuses.includes(status)) {
            return res.status(400).json({
                success: false,
                message: "Invalid order status."
            });
        }

        const order = db.prepare(`
            SELECT id, payment_status, order_status
            FROM orders
            WHERE id = ?
        `).get(orderId);

        if (!order) {
            return res.status(404).json({
                success: false,
                message: "Order not found."
            });
        }

        if (
            ["shipped", "delivered"].includes(status) &&
            order.payment_status !== "paid"
        ) {
            return res.status(400).json({
                success: false,
                message: "Only paid orders can be shipped or delivered."
            });
        }

        if (
            order.order_status === "cancelled" &&
            status !== "cancelled"
        ) {
            return res.status(400).json({
                success: false,
                message: "Cancelled orders cannot be reopened here."
            });
        }

        if (
            order.payment_status === "paid" &&
            status === "cancelled"
        ) {
            return res.status(400).json({
                success: false,
                message: "Paid orders require a refund process before cancellation."
            });
        }

        db.prepare(`
            UPDATE orders
            SET order_status = ?
            WHERE id = ?
        `).run(status, orderId);

        res.json({
            success: true,
            message: "Order status updated successfully.",
            status
        });

    } catch (error) {
        console.error("Update order status error:", error);

        res.status(500).json({
            success: false,
            message: "Unable to update order status."
        });
    }
});


// CANCEL PENDING ORDER - ADMIN ONLY
router.delete("/:id", authenticateAdmin, (req, res) => {
    try {
        const orderId = Number(req.params.id);

        if (!Number.isSafeInteger(orderId) || orderId < 1) {
            return res.status(400).json({
                success: false,
                message: "Invalid order ID."
            });
        }

        const order = db.prepare(`
            SELECT id, payment_status, order_status
            FROM orders
            WHERE id = ?
        `).get(orderId);

        if (!order) {
            return res.status(404).json({
                success: false,
                message: "Order not found."
            });
        }

        if (
            order.payment_status === "paid" ||
            order.order_status !== "pending"
        ) {
            return res.status(400).json({
                success: false,
                message: "Only unpaid pending orders can be cancelled."
            });
        }

        db.prepare(`
            UPDATE orders
            SET order_status = 'cancelled'
            WHERE id = ?
        `).run(orderId);

        res.json({
            success: true,
            message: "Order cancelled successfully."
        });

    } catch (error) {
        console.error("Cancel order error:", error);

        res.status(500).json({
            success: false,
            message: "Unable to cancel order."
        });
    }
});

module.exports = router;


require("dotenv").config();

const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const db = require("./database");

const productsRoutes = require("./routes/products.js");
const adminRoutes = require("./routes/admin.js");
const ordersRoutes = require("./routes/orders.js");

const app = express();

// Security
app.use(helmet());

// CORS configuration
const allowedOrigins = [
    process.env.CUSTOMER_ORIGIN,
    process.env.ADMIN_ORIGIN
].filter(Boolean);

app.use(cors({
    origin: allowedOrigins
}));

// Middleware
app.use(express.json());

// API routes
app.use("/api/products", productsRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/orders", ordersRoutes);

// Homepage
app.get("/", (req, res) => {
    res.json({
        success: true,
        message: "Welcome to H.O.T STORE API"
    });
});

// Database health check
app.get("/api/health", (req, res) => {
    try {
        db.prepare("SELECT 1").get();

        res.json({
            success: true,
            message: "H.O.T STORE backend and database are working!"
        });
    } catch (error) {
        console.error("Database health check failed:", error);

        res.status(500).json({
            success: false,
            message: "Database connection failed"
        });
    }
});

// Unknown routes
app.use((req, res) => {
    res.status(404).json({
        success: false,
        message: "API route not found"
    });
});

// Server configuration
const PORT = process.env.PORT || 3000;

app.listen(PORT, "0.0.0.0", () => {
    console.log(`H.O.T STORE backend running on port ${PORT}`);
});

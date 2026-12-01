require("dotenv").config();

const express = require("express");
const Database = require("better-sqlite3");
const path = require("path");
const crypto = require("crypto");

const app = express();
const db = new Database("hotstore.db");

app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

db.exec(`
CREATE TABLE IF NOT EXISTS orders (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  reference TEXT UNIQUE,
  customer TEXT NOT NULL,
  email TEXT NOT NULL,
  phone TEXT NOT NULL,
  address TEXT NOT NULL,
  items TEXT NOT NULL,
  amount INTEGER NOT NULL,
  payment_provider TEXT,
  payment_status TEXT DEFAULT 'pending',
  order_status TEXT DEFAULT 'pending',
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);
`);

const products = [
  {
    id: 1,
    name: "Premium Wireless Headphones",
    price: 45000,
    category: "Electronics",
    image: "https://images.unsplash.com/photo-1505740420928-5e560c06d30e?w=700",
    description: "Enjoy clear audio with stylish wireless headphones.",
    stock: 15
  },
  {
    id: 2,
    name: "Luxury Wristwatch",
    price: 35000,
    category: "Fashion",
    image: "https://images.unsplash.com/photo-1523275335684-37898b6baf30?w=700",
    description: "A stylish everyday wristwatch.",
    stock: 12
  },
  {
    id: 3,
    name: "Designer Handbag",
    price: 55000,
    category: "Fashion",
    image: "https://images.unsplash.com/photo-1584917865442-de89df76afd3?w=700",
    description: "Elegant handbag for everyday use.",
    stock: 8
  },
  {
    id: 4,
    name: "Smartphone",
    price: 180000,
    category: "Electronics",
    image: "https://images.unsplash.com/photo-1511707171634-5f897ff02aa9?w=700",
    description: "Modern smartphone with a beautiful display.",
    stock: 10
  },
  {
    id: 5,
    name: "Fashion Sneakers",
    price: 42000,
    category: "Footwear",
    image: "https://images.unsplash.com/photo-1542291026-7eec264c27ff?w=700",
    description: "Comfortable sneakers for everyday wear.",
    stock: 20
  },
  {
    id: 6,
    name: "Classic Sunglasses",
    price: 18000,
    category: "Accessories",
    image: "https://images.unsplash.com/photo-1511499767150-a48a237f0083?w=700",
    description: "A stylish accessory for your collection.",
    stock: 25
  },
  {
    id: 7,
    name: "Modern Camera",
    price: 250000,
    category: "Electronics",
    image: "https://images.unsplash.com/photo-1516035069371-29a1b244cc32?w=700",
    description: "Capture your favourite moments.",
    stock: 5
  },
  {
    id: 8,
    name: "Premium Backpack",
    price: 32000,
    category: "Accessories",
    image: "https://images.unsplash.com/photo-1553062407-98eeb64c6a62?w=700",
    description: "A practical backpack with a modern design.",
    stock: 14
  }
];

app.get("/api/products", (req, res) => {
  res.json(products);
});

// Create an order using server-side product prices.
app.post("/api/orders", (req, res) => {
  try {
    const { customer, email, phone, address, items } = req.body;

    if (!customer || !email || !phone || !address ||
        !Array.isArray(items) || items.length === 0) {
      return res.status(400).json({
        error: "Please complete all checkout fields."
      });
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ error: "Invalid email address." });
    }

    let total = 0;
    const verifiedItems = [];

    for (const item of items) {
      const product = products.find(p => p.id === Number(item.id));
      const quantity = Number(item.quantity);

      if (!product || !Number.isInteger(quantity) ||
          quantity < 1 || quantity > product.stock) {
        return res.status(400).json({
          error: "Invalid product or quantity."
        });
      }

      total += product.price * quantity;

      verifiedItems.push({
        id: product.id,
        name: product.name,
        price: product.price,
        quantity
      });
    }

    const shipping = 2500;
    total += shipping;

    const reference = "HOT-" + crypto.randomUUID();

    const result = db.prepare(`
      INSERT INTO orders
      (reference, customer, email, phone, address, items, amount)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(
      reference,
      customer,
      email,
      phone,
      address,
      JSON.stringify(verifiedItems),
      total
    );

    res.json({
      orderId: result.lastInsertRowid,
      reference,
      amount: total,
      shipping
    });

  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Could not create order." });
  }
});

// Initialize payment.
app.post("/api/payments/initialize", async (req, res) => {
  try {
    const { orderId, provider } = req.body;

    const order = db.prepare(
      "SELECT * FROM orders WHERE id = ?"
    ).get(orderId);

    if (!order || order.payment_status !== "pending") {
      return res.status(400).json({ error: "Invalid order." });
    }

    const baseURL = process.env.BASE_URL;

    if (provider === "paystack") {
      if (!process.env.PAYSTACK_SECRET_KEY) {
        return res.status(500).json({ error: "Paystack is not configured." });
      }

      const response = await fetch(
        "https://api.paystack.co/transaction/initialize",
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${process.env.PAYSTACK_SECRET_KEY}`,
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            email: order.email,
            amount: order.amount * 100,
            reference: order.reference,
            callback_url: `${baseURL}/payment-result`
          })
        }
      );

      const data = await response.json();

      if (!data.status) {
        return res.status(400).json({ error: "Paystack initialization failed." });
      }

      db.prepare(
        "UPDATE orders SET payment_provider = ? WHERE id = ?"
      ).run("paystack", orderId);

      return res.json({ url: data.data.authorization_url });
    }

    if (provider === "flutterwave") {
      if (!process.env.FLUTTERWAVE_SECRET_KEY) {
        return res.status(500).json({ error: "Flutterwave is not configured." });
      }

      const response = await fetch(
        "https://api.flutterwave.com/v3/payments",
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${process.env.FLUTTERWAVE_SECRET_KEY}`,
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            tx_ref: order.reference,
            amount: order.amount,
            currency: "NGN",
            redirect_url: `${baseURL}/payment-result`,
            customer: {
              email: order.email,
              name: order.customer,
              phonenumber: order.phone
            },
            customizations: {
              title: "H.O.T STORE",
              description: "Payment for your H.O.T Store order"
            }
          })
        }
      );

      const data = await response.json();

      if (data.status !== "success") {
        return res.status(400).json({ error: "Flutterwave initialization failed." });
      }

      db.prepare(
        "UPDATE orders SET payment_provider = ? WHERE id = ?"
      ).run("flutterwave", orderId);

      return res.json({ url: data.data.link });
    }

    res.status(400).json({ error: "Unsupported payment provider." });

  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Payment initialization failed." });
  }
});

// Verify payment after the customer returns.
app.get("/api/payments/verify", async (req, res) => {
  try {
    const { reference, transaction_id } = req.query;

    const order = db.prepare(
      "SELECT * FROM orders WHERE reference = ?"
    ).get(reference);

    if (!order) {
      return res.status(404).json({ error: "Order not found." });
    }

    if (order.payment_status === "paid") {
      return res.json({
        success: true,
        reference: order.reference
      });
    }

    let paid = false;

    if (order.payment_provider === "paystack") {
      const response = await fetch(
        `https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`,
        {
          headers: {
            Authorization: `Bearer ${process.env.PAYSTACK_SECRET_KEY}`
          }
        }
      );

      const data = await response.json();

      paid =
        data.status &&
        data.data.status === "success" &&
        data.data.reference === order.reference &&
        data.data.amount === order.amount * 100 &&
        data.data.currency === "NGN";
    }

    if (order.payment_provider === "flutterwave") {
      if (!transaction_id) {
        return res.status(400).json({ error: "Missing transaction ID." });
      }

      const response = await fetch(
        `https://api.flutterwave.com/v3/transactions/${encodeURIComponent(transaction_id)}/verify`,
        {
          headers: {
            Authorization: `Bearer ${process.env.FLUTTERWAVE_SECRET_KEY}`
          }
        }
      );

      const data = await response.json();

      paid =
        data.status === "success" &&
        data.data.status === "successful" &&
        data.data.tx_ref === order.reference &&
        Number(data.data.amount) >= order.amount &&
        data.data.currency === "NGN";
    }

    if (!paid) {
      return res.status(400).json({
        success: false,
        error: "Payment could not be verified."
      });
    }

    db.prepare(`
      UPDATE orders
      SET payment_status = 'paid', order_status = 'processing'
      WHERE id = ?
    `).run(order.id);

    res.json({
      success: true,
      reference: order.reference
    });

  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Payment verification failed." });
  }
});

// Payment result page.
app.get("/payment-result", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "index.html"));
});

// Look up order status.
app.get("/api/orders/:reference", (req, res) => {
  const order = db.prepare(`
    SELECT reference, payment_status, order_status, amount, created_at
    FROM orders WHERE reference = ?
  `).get(req.params.reference);

  if (!order) {
    return res.status(404).json({ error: "Order not found." });
  }

  res.json(order);
});

app.listen(process.env.PORT || 3000, () => {
  console.log(`H.O.T STORE running at ${process.env.BASE_URL}`);
});
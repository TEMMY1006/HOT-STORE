
// ==========================================
// H.O.T STORE - CUSTOMER WEBSITE
// ==========================================

const API_URL = "http://localhost:3000/api";

let products = [];

let cart = JSON.parse(localStorage.getItem("hotCart")) || [];

let activeCategory = "All";

let isCheckingOut = false;


// ==========================================
// CURRENCY FORMAT
// ==========================================

const formatMoney = amount =>
    new Intl.NumberFormat("en-NG", {
        style: "currency",
        currency: "NGN",
        maximumFractionDigits: 0
    }).format(Number(amount) || 0);


// ==========================================
// SAFE HTML
// ==========================================

function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, character => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
    })[character]);
}


// ==========================================
// SAFE JSON RESPONSE HANDLER
// ==========================================

async function readJSON(response) {
    const contentType = response.headers.get("content-type") || "";

    if (!contentType.includes("application/json")) {
        const responseText = await response.text();

        console.error("Non-JSON server response:", responseText);

        throw new Error(
            "The server returned an invalid response. Check your backend URL and server."
        );
    }

    return await response.json();
}


// ==========================================
// LOAD PRODUCTS FROM BACKEND
// ==========================================

async function loadProducts() {
    const grid = document.getElementById("productGrid");

    try {
        const response = await fetch(`${API_URL}/products`);

        const data = await readJSON(response);

        if (!response.ok) {
            throw new Error(data.message || "Could not load products.");
        }

        products = data.products || [];

        // Remove products that no longer exist
        cart = cart.filter(item =>
            products.some(product => Number(product.id) === Number(item.id))
        );

        saveCart();

        displayProducts(products);

    } catch (error) {
        console.error("Product loading error:", error);

        grid.innerHTML = `
            <p>Unable to load products. Please check your connection and refresh.</p>
        `;
    }
}


// ==========================================
// DISPLAY PRODUCTS
// ==========================================

function displayProducts(list) {
    const grid = document.getElementById("productGrid");

    if (!grid) return;

    if (!list.length) {
        grid.innerHTML = "<p>No products found.</p>";
        return;
    }

    grid.innerHTML = list.map(product => `
        <article class="product-card">

            <img
                src="${escapeHTML(product.image || "")}"
                alt="${escapeHTML(product.name)}"
                loading="lazy"
                onerror="this.style.visibility='hidden'"
            >

            <p class="category">
                ${escapeHTML(product.category)}
            </p>

            <h3>${escapeHTML(product.name)}</h3>

            <p class="price">
                ${formatMoney(product.price)}
            </p>

            <p class="stock">
                ${Number(product.stock) > 0
                    ? `${Number(product.stock)} available`
                    : "Out of stock"}
            </p>

            <button
                class="add-button"
                ${Number(product.stock) < 1 ? "disabled" : ""}
                onclick="addToCart(${Number(product.id)})"
            >
                ${Number(product.stock) > 0
                    ? "Add to bag +"
                    : "Out of stock"}
            </button>

        </article>
    `).join("");
}


// ==========================================
// SAVE CART
// ==========================================

function saveCart() {
    localStorage.setItem("hotCart", JSON.stringify(cart));

    updateCart();
}


// ==========================================
// ADD TO CART
// ==========================================

function addToCart(id) {
    const product = products.find(
        item => Number(item.id) === Number(id)
    );

    if (!product) return;

    const existing = cart.find(
        item => Number(item.id) === Number(id)
    );

    const quantity = existing
        ? existing.quantity + 1
        : 1;

    if (quantity > Number(product.stock)) {
        return showToast("Maximum available stock reached.");
    }

    if (existing) {
        existing.quantity++;
    } else {
        cart.push({
            id: Number(product.id),
            quantity: 1
        });
    }

    saveCart();

    showToast("Product added to your bag!");
}


// ==========================================
// CART SUBTOTAL
// ==========================================

function getSubtotal() {
    return cart.reduce((sum, item) => {
        const product = products.find(
            p => Number(p.id) === Number(item.id)
        );

        return sum + (
            product
                ? Number(product.price) * Number(item.quantity)
                : 0
        );
    }, 0);
}


// ==========================================
// UPDATE CART DISPLAY
// ==========================================

function updateCart() {
    const count = cart.reduce(
        (sum, item) => sum + Number(item.quantity),
        0
    );

    const cartCount = document.getElementById("cartCount");

    if (cartCount) {
        cartCount.textContent = count;
    }

    const itemsContainer = document.getElementById("cartItems");

    if (!itemsContainer) return;

    if (!cart.length) {
        itemsContainer.textContent =
            "Your shopping bag is empty.";
    } else {
        itemsContainer.innerHTML = cart.map(item => {

            const product = products.find(
                p => Number(p.id) === Number(item.id)
            );

            if (!product) return "";

            return `
                <div class="cart-item">

                    <img
                        src="${escapeHTML(product.image || "")}"
                        alt="${escapeHTML(product.name)}"
                    >

                    <div class="cart-item-info">

                        <strong>
                            ${escapeHTML(product.name)}
                        </strong>

                        <p>
                            ${formatMoney(product.price)}
                        </p>

                        <div class="quantity-controls">

                            <button
                                onclick="changeQuantity(${Number(product.id)}, -1)"
                            >−</button>

                            <span>${Number(item.quantity)}</span>

                            <button
                                onclick="changeQuantity(${Number(product.id)}, 1)"
                            >+</button>

                            <button
                                onclick="removeItem(${Number(product.id)})"
                            >Remove</button>

                        </div>

                    </div>

                </div>
            `;
        }).join("");
    }

    const subtotal = getSubtotal();

    const shipping = cart.length ? 2500 : 0;

    const total = subtotal + shipping;

    document.getElementById("subtotal").textContent =
        formatMoney(subtotal);

    document.getElementById("delivery").textContent =
        formatMoney(shipping);

    document.getElementById("total").textContent =
        formatMoney(total);

    document.getElementById("checkoutTotal").textContent =
        formatMoney(total);
}


// ==========================================
// CHANGE QUANTITY
// ==========================================

function changeQuantity(id, amount) {
    const item = cart.find(
        i => Number(i.id) === Number(id)
    );

    const product = products.find(
        p => Number(p.id) === Number(id)
    );

    if (!item || !product) return;

    const next = Number(item.quantity) + amount;

    if (next < 1) {
        return removeItem(id);
    }

    if (next > Number(product.stock)) {
        return showToast("Maximum available stock reached.");
    }

    item.quantity = next;

    saveCart();
}


// ==========================================
// REMOVE ITEM
// ==========================================

function removeItem(id) {
    cart = cart.filter(
        item => Number(item.id) !== Number(id)
    );

    saveCart();

    showToast("Product removed from bag.");
}


// ==========================================
// CART DRAWER
// ==========================================

function toggleCart() {
    document.getElementById("cartDrawer").classList.toggle("open");

    document.getElementById("overlay").classList.toggle("show");
}


// ==========================================
// MOBILE NAVIGATION
// ==========================================

function toggleMenu() {
    document.getElementById("navigation").classList.toggle("show");
}


// ==========================================
// CATEGORY FILTER
// ==========================================

function filterCategory(category, button) {
    activeCategory = category;

    document.querySelectorAll(".filter").forEach(btn => {
        btn.classList.remove("active");
    });

    if (button) {
        button.classList.add("active");
    } else {
        document.querySelectorAll(".filter").forEach(btn => {
            if (btn.textContent.trim() === category) {
                btn.classList.add("active");
            }
        });
    }

    const filtered = category === "All"
        ? products
        : products.filter(
            p => p.category === category
        );

    displayProducts(filtered);

    document.getElementById("shop").scrollIntoView({
        behavior: "smooth"
    });
}


// ==========================================
// SEARCH PRODUCTS
// ==========================================

function searchProducts() {
    const query = document.getElementById("searchInput")
        .value.toLowerCase().trim();

    const filtered = products.filter(product => {

        const matchesCategory =
            activeCategory === "All" ||
            product.category === activeCategory;

        const matchesSearch =
            product.name.toLowerCase().includes(query) ||
            product.category.toLowerCase().includes(query);

        return matchesCategory && matchesSearch;
    });

    displayProducts(filtered);
}


// ==========================================
// OPEN CHECKOUT
// ==========================================

function openCheckout() {
    if (!cart.length) {
        return showToast("Your shopping bag is empty.");
    }

    toggleCart();

    document.getElementById("checkoutModal").classList.add("show");
}


// ==========================================
// CLOSE CHECKOUT
// ==========================================

function closeCheckout() {
    document.getElementById("checkoutModal").classList.remove("show");
}


// ==========================================
// CREATE CUSTOMER ORDER
// ==========================================

document.getElementById("checkoutForm")
    .addEventListener("submit", async event => {

    event.preventDefault();

    if (isCheckingOut) return;

    if (!cart.length) {
        return showToast("Your shopping bag is empty.");
    }

    const button = document.getElementById("payButton");

    isCheckingOut = true;

    button.disabled = true;
    button.textContent = "Creating order...";

    try {
        const form = new FormData(event.target);

        const customerData = {
            customer: String(form.get("customer") || "").trim(),
            email: String(form.get("email") || "").trim(),
            phone: String(form.get("phone") || "").trim(),
            address: String(form.get("address") || "").trim(),

            items: cart.map(item => ({
                id: Number(item.id),
                quantity: Number(item.quantity)
            }))
        };

        if (
            !customerData.customer ||
            !customerData.email ||
            !customerData.phone ||
            !customerData.address
        ) {
            throw new Error("Please complete all checkout details.");
        }

        const orderResponse = await fetch(
            `${API_URL}/orders`,
            {
                method: "POST",

                headers: {
                    "Content-Type": "application/json"
                },

                body: JSON.stringify(customerData)
            }
        );

        const order = await readJSON(orderResponse);

        if (!orderResponse.ok || !order.success) {
            throw new Error(
                order.message || "Unable to create your order."
            );
        }

        // Save order reference
        sessionStorage.setItem(
            "hotOrderReference",
            order.reference
        );

        // Clear cart after order is successfully saved
        cart = [];

        localStorage.removeItem("hotCart");

        updateCart();

        closeCheckout();

        event.target.reset();

        // Display confirmation
        showOrderConfirmation(order);

    } catch (error) {

        console.error("Checkout error:", error);

        showToast(error.message || "Something went wrong.");

    } finally {

        isCheckingOut = false;

        button.disabled = false;

        button.textContent = "Continue to payment →";
    }
});


// ==========================================
// ORDER CONFIRMATION
// ==========================================

function showOrderConfirmation(order) {
    const confirmation = document.createElement("div");

    confirmation.id = "orderConfirmation";

    confirmation.style.cssText = `
        position: fixed;
        inset: 0;
        background: rgba(0,0,0,0.85);
        z-index: 99999;
        display: grid;
        place-items: center;
        padding: 20px;
        font-family: Arial, sans-serif;
    `;

    confirmation.innerHTML = `
        <div style="
            background: white;
            color: #222;
            padding: 35px;
            max-width: 450px;
            width: 100%;
            border-radius: 12px;
            text-align: center;
        ">

            <h2 style="color:#14865d;">
                Order created successfully!
            </h2>

            <p>Thank you for shopping with H.O.T STORE.</p>

            <p>Your order reference:</p>

            <h3>${escapeHTML(order.reference)}</h3>

            <p>
                Order amount:
                <strong>${formatMoney(order.amount)}</strong>
            </p>

            <p>
                Payment status:
                <strong>${escapeHTML(order.paymentStatus)}</strong>
            </p>

            <p>
                Your order is awaiting payment confirmation.
            </p>

            <button
                onclick="document.getElementById('orderConfirmation').remove()"
                style="
                    background:#c49a45;
                    color:white;
                    border:0;
                    padding:14px 25px;
                    border-radius:6px;
                    cursor:pointer;
                    margin-top:15px;
                "
            >
                Continue Shopping
            </button>

        </div>
    `;

    document.body.appendChild(confirmation);
}


// ==========================================
// PAYMENT RETURN NOTICE
// ==========================================

// Actual payment verification will be connected
// after the backend payment routes are implemented.

async function checkPayment() {
    const params = new URLSearchParams(window.location.search);

    if (
        params.has("reference") ||
        params.has("tx_ref") ||
        params.has("transaction_id")
    ) {
        showToast(
            "Payment verification is not configured yet. Please contact the store with your order reference."
        );
    }
}


// ==========================================
// NEWSLETTER
// ==========================================

function subscribeNewsletter(event) {
    event.preventDefault();

    showToast("Thanks for your interest in H.O.T STORE!");

    event.target.reset();
}


// ==========================================
// TOAST NOTIFICATION
// ==========================================

function showToast(message) {
    const toast = document.getElementById("toast");

    if (!toast) {
        alert(message);
        return;
    }

    toast.textContent = message;

    toast.classList.add("show");

    setTimeout(() => {
        toast.classList.remove("show");
    }, 3000);
}


// ==========================================
// INITIALIZE STORE
// ==========================================

async function initializeStore() {
    await loadProducts();

    updateCart();

    await checkPayment();
}

initializeStore();

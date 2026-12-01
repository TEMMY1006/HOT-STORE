
const API_URL = "http://localhost:3000/api";

// Backend data
let products = [];
let orders = [];
let customers = [];

let demoMode = false;

// Format Nigerian currency
const money = amount =>
  "₦" + Number(amount || 0).toLocaleString("en-NG");

// Escape HTML for safe display
const escapeHTML = value =>
  String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[char]);

// Authentication
function getAdminToken() {
  return sessionStorage.getItem("adminToken");
}

function handleSessionExpiry() {
  sessionStorage.removeItem("adminToken");
  alert("Your session has expired. Please log in again.");
  window.location.href = "login.html";
}

// Navigation
const navLinks = document.querySelectorAll(".nav-link");
const pages = document.querySelectorAll(".page");

function showPage(pageName) {
  pages.forEach(page => {
    page.classList.toggle("active", page.id === pageName);
  });

  navLinks.forEach(link => {
    link.classList.toggle("active", link.dataset.page === pageName);
  });

  const titles = {
    dashboard: "Dashboard",
    products: "Products",
    orders: "Orders",
    customers: "Customers",
    inventory: "Inventory",
    reports: "Sales Reports"
  };

  document.getElementById("pageTitle").textContent =
    titles[pageName] || "Dashboard";

  document.getElementById("sidebar").classList.remove("open");
}

navLinks.forEach(link => {
  link.addEventListener("click", () => {
    showPage(link.dataset.page);
  });
});

document.querySelectorAll("[data-goto]").forEach(button => {
  button.addEventListener("click", () => {
    showPage(button.dataset.goto);
  });
});

document.getElementById("menuToggle").addEventListener("click", () => {
  document.getElementById("sidebar").classList.toggle("open");
});

// Date
document.getElementById("todayDate").textContent =
  new Date().toLocaleDateString("en-NG", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric"
  });

// Dashboard
function updateDashboard() {
  const revenue = orders
    .filter(order => order.payment_status === "paid")
    .reduce((sum, order) => sum + Number(order.amount || 0), 0);

  document.getElementById("revenueStat").textContent = money(revenue);
  document.getElementById("ordersStat").textContent = orders.length;
  document.getElementById("customersStat").textContent = customers.length;
  document.getElementById("productsStat").textContent = products.length;

  document.getElementById("availableStock").textContent =
    products.reduce((sum, product) =>
      sum + Number(product.stock || 0), 0);

  document.getElementById("lowStock").textContent =
    products.filter(product => Number(product.stock) <= 5).length;

  document.getElementById("pendingOrders").textContent =
    orders.filter(order => order.order_status === "pending").length;

  document.getElementById("completedOrders").textContent =
    orders.filter(order => order.order_status === "delivered").length;

  document.getElementById("reportRevenue").textContent = money(revenue);
  document.getElementById("reportOrders").textContent = orders.length;

  document.getElementById("reportCompleted").textContent =
    orders.filter(order => order.order_status === "delivered").length;

  renderRecentOrders();
}

// Recent orders
function renderRecentOrders() {
  const tbody = document.getElementById("recentOrders");

  if (!orders.length) {
    tbody.innerHTML =
      '<tr><td colspan="4">No orders have been recorded yet.</td></tr>';
    return;
  }

  tbody.innerHTML = orders.slice(0, 5).map(order => `
    <tr>
      <td>${escapeHTML(order.reference)}</td>
      <td>${escapeHTML(order.customer_name)}</td>
      <td>${money(order.amount)}</td>
      <td>
        <span class="status ${order.order_status === "delivered" ? "completed" : ""}">
          ${escapeHTML(order.order_status)}
        </span>
      </td>
    </tr>
  `).join("");
}

// Product management
const modal = document.getElementById("productModal");
const productForm = document.getElementById("productForm");

function openProductModal(product = null) {
  productForm.reset();

  document.getElementById("editProductId").value = product?.id || "";
  document.getElementById("productName").value = product?.name || "";
  document.getElementById("productCategory").value = product?.category || "";
  document.getElementById("productPrice").value = product?.price ?? "";
  document.getElementById("productStock").value = product?.stock ?? "";
  document.getElementById("productImage").value = product?.image || "";

  document.getElementById("modalTitle").textContent =
    product ? "Edit Product" : "Add New Product";

  modal.classList.add("show");
}

function closeProductModal() {
  modal.classList.remove("show");
}

document.getElementById("addProductBtn")
  .addEventListener("click", () => openProductModal());

document.getElementById("closeModal")
  .addEventListener("click", closeProductModal);

document.getElementById("cancelModal")
  .addEventListener("click", closeProductModal);

modal.addEventListener("click", event => {
  if (event.target === modal) {
    closeProductModal();
  }
});

// Add and edit products
productForm.addEventListener("submit", async event => {
  event.preventDefault();

  const editId = document.getElementById("editProductId").value;

  const product = {
    name: document.getElementById("productName").value.trim(),
    category: document.getElementById("productCategory").value.trim(),
    price: Number(document.getElementById("productPrice").value),
    stock: Number(document.getElementById("productStock").value),
    image: document.getElementById("productImage").value.trim()
  };

  if (
    !product.name ||
    !product.category ||
    !Number.isFinite(product.price) ||
    !Number.isFinite(product.stock) ||
    product.price < 0 ||
    product.stock < 0
  ) {
    alert("Please enter valid product details.");
    return;
  }

  try {
    const token = getAdminToken();

    const response = await fetch(
      editId
        ? `${API_URL}/admin/products/${editId}`
        : `${API_URL}/admin/products`,
      {
        method: editId ? "PUT" : "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${token}`
        },
        body: JSON.stringify(product)
      }
    );

    if (response.status === 401 || response.status === 403) {
      handleSessionExpiry();
      return;
    }

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.message || "Could not save product.");
    }

    await loadBackendData();

    closeProductModal();

    alert(editId
      ? "Product updated successfully."
      : "Product added successfully.");

  } catch (error) {
    console.error("Product error:", error);
    alert(error.message || "Could not save product.");
  }
});

// Display products
function renderProducts(search = "") {
  const tbody = document.getElementById("productTable");

  const filtered = products.filter(product =>
    String(product.name || "")
      .toLowerCase()
      .includes(search.toLowerCase())
  );

  if (!filtered.length) {
    tbody.innerHTML =
      '<tr><td colspan="5">No products found.</td></tr>';
    return;
  }

  tbody.innerHTML = filtered.map(product => `
    <tr>
      <td>
        <div class="product-cell">
          <img src="${escapeHTML(product.image || "")}"
               alt=""
               onerror="this.style.visibility='hidden'">
          ${escapeHTML(product.name)}
        </div>
      </td>

      <td>${escapeHTML(product.category)}</td>
      <td>${money(product.price)}</td>
      <td>${Number(product.stock)}</td>

      <td>
        <button class="action-btn edit-product"
                data-id="${escapeHTML(product.id)}"
                aria-label="Edit product">
          <i data-lucide="pencil"></i>
        </button>

        <button class="action-btn delete delete-product"
                data-id="${escapeHTML(product.id)}"
                aria-label="Delete product">
          <i data-lucide="trash-2"></i>
        </button>
      </td>
    </tr>
  `).join("");

  if (window.lucide) lucide.createIcons();
}

document.getElementById("productSearch")
  .addEventListener("input", event => {
    renderProducts(event.target.value);
  });

// Edit and delete products
document.getElementById("productTable")
  .addEventListener("click", async event => {

    const editButton = event.target.closest(".edit-product");
    const deleteButton = event.target.closest(".delete-product");

    if (editButton) {
      const product = products.find(
        item => String(item.id) === editButton.dataset.id
      );

      if (product) openProductModal(product);
    }

    if (deleteButton) {
      const id = deleteButton.dataset.id;

      if (!confirm("Are you sure you want to delete this product?")) {
        return;
      }

      try {
        const response = await fetch(
          `${API_URL}/admin/products/${id}`,
          {
            method: "DELETE",
            headers: {
              "Authorization": `Bearer ${getAdminToken()}`
            }
          }
        );

        if (response.status === 401 || response.status === 403) {
          handleSessionExpiry();
          return;
        }

        const data = await response.json();

        if (!response.ok) {
          throw new Error(data.message || "Could not delete product.");
        }

        await loadBackendData();

        alert("Product deleted successfully.");

      } catch (error) {
        console.error("Delete error:", error);
        alert(error.message || "Could not delete product.");
      }
    }
  });

// Orders
function renderOrders(search = "") {
  const tbody = document.getElementById("orderTable");

  const filtered = orders.filter(order =>
    `${order.id} ${order.reference} ${order.customer_name}`
      .toLowerCase()
      .includes(search.toLowerCase())
  );

  if (!filtered.length) {
    tbody.innerHTML =
      '<tr><td colspan="5">No orders have been recorded yet.</td></tr>';
    return;
  }

  tbody.innerHTML = filtered.map(order => `
    <tr>
      <td>${escapeHTML(order.reference)}</td>
      <td>${escapeHTML(order.customer_name)}</td>
      <td>${money(order.amount)}</td>
      <td>${escapeHTML(order.payment_status)}</td>

      <td>
        <select class="order-status"
                data-id="${escapeHTML(order.id)}">

          ${["pending", "processing", "shipped", "delivered", "cancelled"].map(status =>
            `<option value="${status}"
              ${order.order_status === status ? "selected" : ""}>
              ${status.charAt(0).toUpperCase() + status.slice(1)}
            </option>`
          ).join("")}

        </select>
      </td>
    </tr>
  `).join("");
}

document.getElementById("orderSearch")
  .addEventListener("input", event => {
    renderOrders(event.target.value);
  });

// Update order status
document.getElementById("orderTable")
  .addEventListener("change", async event => {

    if (!event.target.matches(".order-status")) return;

    const id = event.target.dataset.id;
    const status = event.target.value;

    try {
      const response = await fetch(
        `${API_URL}/orders/${id}/status`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            "Authorization": `Bearer ${getAdminToken()}`
          },
          body: JSON.stringify({ status })
        }
      );

      if (response.status === 401 || response.status === 403) {
        handleSessionExpiry();
        return;
      }

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Could not update order status.");
      }

      await loadBackendData();

      alert("Order status updated successfully.");

    } catch (error) {
      console.error("Order update error:", error);
      alert(error.message || "Could not update order status.");
      await loadBackendData();
    }
  });

// Customers
function renderCustomers(search = "") {
  const tbody = document.getElementById("customerTable");

  const filtered = customers.filter(customer =>
    `${customer.name} ${customer.email}`
      .toLowerCase()
      .includes(search.toLowerCase())
  );

  if (!filtered.length) {
    tbody.innerHTML =
      '<tr><td colspan="4">No registered customers yet.</td></tr>';
    return;
  }

  tbody.innerHTML = filtered.map(customer => `
    <tr>
      <td>${escapeHTML(customer.name)}</td>
      <td>${escapeHTML(customer.email)}</td>
      <td>${escapeHTML(customer.phone)}</td>
      <td>${Number(customer.orders || 0)}</td>
    </tr>
  `).join("");
}

document.getElementById("customerSearch")
  .addEventListener("input", event => {
    renderCustomers(event.target.value);
  });

// Inventory
function renderInventory() {
  const tbody = document.getElementById("inventoryTable");

  if (!products.length) {
    tbody.innerHTML =
      '<tr><td colspan="3">No inventory records yet.</td></tr>';
    return;
  }

  tbody.innerHTML = products.map(product => {
    const low = Number(product.stock) <= 5;

    return `
      <tr>
        <td>${escapeHTML(product.name)}</td>
        <td>${Number(product.stock)}</td>
        <td>
          <span class="status ${low ? "" : "completed"}">
            ${low ? "Low stock" : "Available"}
          </span>
        </td>
      </tr>
    `;
  }).join("");
}

// Load backend data
async function loadBackendData() {
  const token = getAdminToken();

  if (!token) {
    window.location.href = "login.html";
    return;
  }

  const headers = {
    "Authorization": `Bearer ${token}`
  };

  try {
    // Load products
    const productResponse = await fetch(
      `${API_URL}/admin/products`,
      { headers }
    );

    if (
      productResponse.status === 401 ||
      productResponse.status === 403
    ) {
      handleSessionExpiry();
      return;
    }

    if (!productResponse.ok) {
      throw new Error("Could not load products.");
    }

    const productData = await productResponse.json();
    products = productData.products || [];

    // Load orders
    const orderResponse = await fetch(
      `${API_URL}/orders`,
      { headers }
    );

    if (
      orderResponse.status === 401 ||
      orderResponse.status === 403
    ) {
      handleSessionExpiry();
      return;
    }

    if (!orderResponse.ok) {
      throw new Error("Could not load orders.");
    }

    const orderData = await orderResponse.json();
    orders = orderData.orders || [];

    // Build customer list from orders
    const customerMap = new Map();

    orders.forEach(order => {
      if (order.customer_email) {
        const email = order.customer_email;

        if (!customerMap.has(email)) {
          customerMap.set(email, {
            name: order.customer_name,
            email,
            phone: order.customer_phone,
            orders: 0
          });
        }

        customerMap.get(email).orders++;
      }
    });

    customers = Array.from(customerMap.values());

    // Refresh dashboard
    renderAll();

    console.log("Products loaded:", products);
    console.log("Orders loaded:", orders);
    console.log("Customers loaded:", customers);

  } catch (error) {
    console.error("Backend error:", error);

    alert(
      "Could not load dashboard data. " +
      "Check that your backend is running."
    );
  }
}

// Render everything
function renderAll() {
  renderProducts();
  renderOrders();
  renderCustomers();
  renderInventory();
  updateDashboard();

  if (window.lucide) lucide.createIcons();
}

// Logout
document.getElementById("logoutBtn")
  .addEventListener("click", () => {
    if (confirm("Are you sure you want to log out?")) {
      sessionStorage.removeItem("adminToken");
      window.location.href = "login.html";
    }
  });

// Initial setup
loadBackendData();

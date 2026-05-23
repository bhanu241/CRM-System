const appState = {
  employees: [],
  customers: [],
  products: [],
  orders: [],
  payments: [],
  followups: [],
  feedbacks: [],
  metrics: { customers: 0, products: 0, orders: 0, salesValue: 0 },
  recentOrders: [],
  recentOrdersFilter: "new"
};
let revenueChartInstance = null;
let categoryChartInstance = null;
let orderStatsChartInstance = null;
let paymentStatsChartInstance = null;

const PAGE_MAP = {
  "/dashboard.html": "dashboard",
  "/employees.html": "employees",
  "/employee_dashboard.html": "employee-dashboard",
  "/customers.html": "customers",
  "/employee_customers.html": "employee-customers",
  "/products.html": "products",
  "/orders.html": "orders",
  "/employee_orders.html": "employee-orders",
  "/employee_payments.html": "employee-payments",
  "/payments.html": "payments",
  "/followups.html": "followups",
  "/employee_followups.html": "employee-followups",
  "/feedback.html": "feedback",
  "/employee_feedback.html": "employee-feedback",
  "/reports.html": "reports"
};

const SESSION_KEY = "crm_logged_user";
const PRODUCT_CATEGORIES = ["Electronics", "Accessories", "Software", "Services", "Home Appliances"];
const INR_FORMATTER = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 2
});

function formatINR(value) {
  return INR_FORMATTER.format(Number(value || 0));
}

function setSession(user) {
  localStorage.setItem(SESSION_KEY, JSON.stringify(user));
}

function getSession() {
  try {
    return JSON.parse(localStorage.getItem(SESSION_KEY) || "null");
  } catch (_) {
    return null;
  }
}

function clearSession() {
  localStorage.removeItem(SESSION_KEY);
}

function normalizeRole(role) {
  return (role || "").toLowerCase();
}

function getDefaultPageByRole(role) {
  return normalizeRole(role) === "employee" ? "/employee_dashboard.html" : "/dashboard.html";
}

function isEmployeePage(pathname) {
  return pathname.startsWith("/employee_");
}

function isAdminOnlyPage(pathname) {
  return ["/dashboard.html", "/employees.html", "/products.html", "/orders.html", "/payments.html", "/reports.html"].includes(pathname);
}

async function api(path, options = {}) {
  const response = await fetch(path, {
    headers: { "Content-Type": "application/json" },
    ...options
  });
  let data = {};
  try {
    data = await response.json();
  } catch (_) {}
  if (!response.ok) {
    throw new Error(data.message || "Request failed");
  }
  return data;
}

async function runAction(task) {
  try {
    await task();
  } catch (error) {
    alert(error.message || "Operation failed");
  }
}

function byId(id) {
  return document.getElementById(id);
}

function currentPageKey() {
  const pathname = window.location.pathname.toLowerCase();
  return PAGE_MAP[pathname] || "";
}

function enforceAccessControl() {
  const pathname = window.location.pathname.toLowerCase();
  const session = getSession();
  const onLoginPage = pathname === "/" || pathname.endsWith("/index.html");

  if (onLoginPage) {
    if (session?.role) {
      window.location.href = getDefaultPageByRole(session.role);
      return false;
    }
    return true;
  }

  if (!session?.role) {
    window.location.href = "/index.html";
    return false;
  }

  const role = normalizeRole(session.role);
  if (role === "employee" && isAdminOnlyPage(pathname)) {
    window.location.href = "/employee_dashboard.html";
    return false;
  }
  if (role === "admin" && isEmployeePage(pathname)) {
    window.location.href = "/dashboard.html";
    return false;
  }
  return true;
}

function setActiveNav() {
  const page = currentPageKey();
  document.querySelectorAll(".tab").forEach((el) => {
    if (el.dataset.page === page) {
      el.classList.add("active");
    } else {
      el.classList.remove("active");
    }
  });
}

function setupAuth() {
  const loginForm = byId("loginForm");
  const logoutBtn = byId("logoutBtn");
  const authSection = byId("authSection");
  const crmSection = byId("crmSection");
  const authError = byId("authError");

  if (loginForm && authSection && crmSection && authError) {
    loginForm.addEventListener("submit", (event) => {
      event.preventDefault();
      handleLogin().catch(() => {
        authError.classList.remove("hidden");
      });
    });
  }

  if (logoutBtn) {
    logoutBtn.addEventListener("click", () => {
      clearSession();
      window.location.href = "/index.html";
    });
  }
}

async function handleLogin() {
  const username = byId("username").value.trim();
  const password = byId("password").value.trim();
  const selectedRole = document.querySelector('input[name="loginRole"]:checked')?.value;
  const role = selectedRole || byId("loginRole")?.value || "";
  const result = await api("/api/login", {
    method: "POST",
    body: JSON.stringify({ username, password, role })
  });
  setSession(result.user);
  window.location.href = getDefaultPageByRole(result.user.role);
}

function setupTabs() {
  const tabs = document.querySelectorAll(".tab");
  tabs.forEach((tabButton) => {
    if (!tabButton.dataset.tab) return;
    tabButton.addEventListener("click", () => {
      tabs.forEach((b) => b.classList.remove("active"));
      tabButton.classList.add("active");
      document.querySelectorAll(".tab-content").forEach((panel) => panel.classList.add("hidden"));
      const activePanel = byId(tabButton.dataset.tab);
      if (activePanel) activePanel.classList.remove("hidden");
    });
  });
}

function setupCustomerForm() {
  const form = byId("customerForm");
  if (!form) return;
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const payload = {
      name: byId("customerName").value.trim(),
      phone: byId("customerPhone").value.trim(),
      email: byId("customerEmail").value.trim(),
      address: byId("customerAddress").value.trim()
    };
    if (!payload.name || !payload.phone) return;
    await runAction(async () => {
      await api("/api/customers", { method: "POST", body: JSON.stringify(payload) });
      event.target.reset();
      await refreshAllData();
      renderAll();
    });
  });

  const search = byId("customerSearch");
  if (search) search.addEventListener("input", renderCustomers);
}

function setupProductForm() {
  const form = byId("productForm");
  if (!form) return;
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const payload = {
      name: byId("productName").value.trim(),
      category: byId("productCategory")?.value || "",
      price: Number(byId("productPrice").value),
      quantity: Number(byId("productQty").value)
    };
    if (!payload.name || !PRODUCT_CATEGORIES.includes(payload.category) || Number.isNaN(payload.price) || Number.isNaN(payload.quantity)) return;
    await api("/api/products", { method: "POST", body: JSON.stringify(payload) });
    event.target.reset();
    await refreshAllData();
    renderAll();
  });
}

function setupEmployeeForm() {
  const form = byId("employeeForm");
  if (!form) return;
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const payload = {
      name: byId("employeeName").value.trim(),
      email: byId("employeeEmail").value.trim(),
      password: byId("employeePassword").value.trim()
    };
    if (!payload.name || !payload.email || !payload.password) return;
    await runAction(async () => {
      await api("/api/employees", { method: "POST", body: JSON.stringify(payload) });
      event.target.reset();
      await refreshAllData();
      renderAll();
    });
  });
}

function setupOrderForm() {
  const form = byId("orderForm");
  if (!form) return;
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const payload = {
      customerId: byId("orderCustomer").value,
      productId: byId("orderProduct").value,
      quantity: Number(byId("orderQty").value),
      status: byId("orderStatus").value
    };
    if (!payload.customerId || !payload.productId || payload.quantity < 1) return;
    await api("/api/orders", { method: "POST", body: JSON.stringify(payload) });
    event.target.reset();
    await refreshAllData();
    renderAll();
  });
}

function setupPaymentForm() {
  const form = byId("paymentForm");
  if (!form) return;
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const payload = {
      orderId: byId("paymentOrder").value,
      amount: Number(byId("paymentAmount").value),
      method: byId("paymentMethod").value,
      status: byId("paymentStatus").value
    };
    if (!payload.orderId || !payload.method || Number.isNaN(payload.amount)) return;
    await api("/api/payments", { method: "POST", body: JSON.stringify(payload) });
    event.target.reset();
    await refreshAllData();
    renderAll();
  });
}

function setupFollowupForm() {
  const form = byId("followupForm");
  if (!form) return;
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const payload = {
      customerId: byId("followupCustomer").value,
      date: byId("followupDate").value,
      note: byId("followupNote").value.trim()
    };
    if (!payload.customerId || !payload.date || !payload.note) return;
    await api("/api/followups", { method: "POST", body: JSON.stringify(payload) });
    event.target.reset();
    await refreshAllData();
    renderAll();
  });
}

function setupFeedbackForm() {
  const form = byId("feedbackForm");
  if (!form) return;
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const payload = {
      customerId: byId("feedbackCustomer").value,
      rating: Number(byId("feedbackRating").value),
      comment: byId("feedbackComment").value.trim()
    };
    if (!payload.customerId || !payload.comment) return;
    await api("/api/feedbacks", { method: "POST", body: JSON.stringify(payload) });
    event.target.reset();
    await refreshAllData();
    renderAll();
  });
}

function setupReport() {
  const generateBtn = byId("generateReportBtn");
  const downloadBtn = byId("downloadReportBtn");
  if (generateBtn) {
    generateBtn.addEventListener("click", async () => {
    const summary = await api("/api/reports/summary");
    const avgRating = summary.averageFeedbackRating || "No ratings";
      const output = byId("reportOutput");
      if (!output) return;
      output.textContent = [
      "CRM SYSTEM REPORT",
      "=================",
      `Date: ${new Date(summary.date).toLocaleString()}`,
      `Total Customers: ${summary.totalCustomers}`,
      `Total Products: ${summary.totalProducts}`,
      `Total Orders: ${summary.totalOrders}`,
      `Total Payments: ${summary.totalPayments}`,
      `Total Follow-ups: ${summary.totalFollowups}`,
      `Average Feedback Rating: ${avgRating}`,
      `Estimated Sales Value: ${formatINR(summary.estimatedSalesValue)}`
      ].join("\n");
    });
  }
  if (downloadBtn) {
    downloadBtn.addEventListener("click", () => {
      window.open("/api/reports/summary.csv", "_blank");
    });
  }
}

function renderMetrics() {
  const grid = byId("metricsGrid");
  if (!grid) return;
  const role = normalizeRole(getSession()?.role);
  const metricItems = role === "employee"
    ? [
        { title: "Customers", value: appState.metrics.customers, icon: "fa-users", iconClass: "orange-icon", trend: "+0%", trendClass: "positive" },
        { title: "Orders", value: appState.metrics.orders, icon: "fa-cart-shopping", iconClass: "purple-icon", trend: "+0%", trendClass: "positive" },
        { title: "Follow-ups", value: appState.followups.length, icon: "fa-phone-volume", iconClass: "blue-icon", trend: "+0%", trendClass: "positive" },
        { title: "Sales Value", value: formatINR(appState.metrics.salesValue), icon: "fa-wallet", iconClass: "green-icon", trend: "+0%", trendClass: "positive" }
      ]
    : [
        { title: "Sales Value", value: formatINR(appState.metrics.salesValue), icon: "fa-dollar-sign", iconClass: "blue-icon", trend: "+0%", trendClass: "positive" },
        { title: "Orders", value: appState.metrics.orders, icon: "fa-cart-shopping", iconClass: "purple-icon", trend: "+0%", trendClass: "positive" },
        { title: "Customers", value: appState.metrics.customers, icon: "fa-users", iconClass: "orange-icon", trend: "+0%", trendClass: "positive" },
        { title: "Products", value: appState.metrics.products, icon: "fa-box-open", iconClass: "green-icon", trend: "+0%", trendClass: "positive" }
      ];
  grid.innerHTML = metricItems
    .map(
      (m) => `
      <div class="card summary-card metric">
        <div class="card-icon ${m.iconClass}">
          <i class="fa-solid ${m.icon}"></i>
        </div>
        <div class="card-info">
          <p class="card-title">${m.title}</p>
          <h3 class="card-value">${m.value}</h3>
          <span class="trend ${m.trendClass}"><i class="fa-solid fa-arrow-up"></i> ${m.trend}</span>
        </div>
      </div>
    `
    )
    .join("");
}

function renderEmployees() {
  const list = byId("employeesList");
  if (!list) return;
  list.innerHTML = appState.employees.length
    ? appState.employees
        .map(
          (e) =>
            `<div class="list-item"><span>${e.name}</span><span><span class="muted">${e.email}</span> <span class="actions"><button data-type="employee-edit" data-id="${e.id}">Edit</button><button class="danger" data-type="employee-delete" data-id="${e.id}">Delete</button></span></span></div>`
        )
        .join("")
    : `<p class="muted">No employees found.</p>`;
}

function renderCustomers() {
  const list = byId("customersList");
  if (!list) return;
  const search = (byId("customerSearch")?.value || "").trim().toLowerCase();
  const filtered = appState.customers.filter((c) => c.name.toLowerCase().includes(search));
  list.innerHTML = filtered.length
    ? filtered
        .map(
          (c) =>
            `<div class="list-item"><span>${c.name} (${c.phone})</span><span><span class="muted">${c.address || "No address"}</span> <span class="actions"><button data-type="customer-edit" data-id="${c.id}">Edit</button><button class="danger" data-type="customer-delete" data-id="${c.id}">Delete</button></span></span></div>`
        )
        .join("")
    : `<p class="muted">No customers found.</p>`;
}

function renderProducts() {
  const list = byId("productsList");
  if (!list) return;
  list.innerHTML = appState.products.length
    ? appState.products
        .map(
          (p) =>
            `<div class="list-item"><span>${p.name}</span><span class="muted">${p.category || "Electronics"} | Price: ${formatINR(p.price)} | Stock: ${p.quantity}</span><span class="actions"><button data-type="product-edit" data-id="${p.id}">Edit</button><button class="danger" data-type="product-delete" data-id="${p.id}">Delete</button></span></div>`
        )
        .join("")
    : `<p class="muted">No products available.</p>`;
}

function renderOrders() {
  const list = byId("ordersList");
  if (!list) return;
  list.innerHTML = appState.orders.length
    ? appState.orders
        .map(
          (o) =>
            `<div class="list-item"><span>${o.id} - ${o.customerName} / ${o.productName}</span><span><span class="muted">Qty: ${o.quantity}, ${o.status}, ${o.date}</span> <span class="actions"><button data-type="order-edit" data-id="${o.id}">Edit</button><button class="danger" data-type="order-delete" data-id="${o.id}">Delete</button></span></span></div>`
        )
        .join("")
    : `<p class="muted">No orders created yet.</p>`;
}

function renderPayments() {
  const list = byId("paymentsList");
  if (!list) return;
  list.innerHTML = appState.payments.length
    ? appState.payments
        .map(
          (p) =>
            `<div class="list-item"><span>${p.id} (${p.method})</span><span><span class="muted">${formatINR(p.amount)} - ${p.status}</span> <span class="actions"><button data-type="payment-edit" data-id="${p.id}">Edit</button><button class="danger" data-type="payment-delete" data-id="${p.id}">Delete</button></span></span></div>`
        )
        .join("")
    : `<p class="muted">No payment records available.</p>`;
}

function renderFollowups() {
  const list = byId("followupsList");
  if (!list) return;
  list.innerHTML = appState.followups.length
    ? appState.followups
        .map(
          (f) =>
            `<div class="list-item"><span>${f.customerName}</span><span><span class="muted">${f.date} - ${f.note}</span> <span class="actions"><button data-type="followup-edit" data-id="${f.id}">Edit</button><button class="danger" data-type="followup-delete" data-id="${f.id}">Delete</button></span></span></div>`
        )
        .join("")
    : `<p class="muted">No follow-ups scheduled.</p>`;
}

function renderFeedbacks() {
  const list = byId("feedbackList");
  if (!list) return;
  list.innerHTML = appState.feedbacks.length
    ? appState.feedbacks
        .map(
          (f) =>
            `<div class="list-item"><span>${f.customerName} (${f.rating}/5)</span><span><span class="muted">${f.comment}</span> <span class="actions"><button data-type="feedback-edit" data-id="${f.id}">Edit</button><button class="danger" data-type="feedback-delete" data-id="${f.id}">Delete</button></span></span></div>`
        )
        .join("")
    : `<p class="muted">No feedback submitted.</p>`;
}

function renderRecentOrders() {
  const list = byId("recentOrders");
  if (!list) return;
  const recent = appState.recentOrders || [];
  const filter = appState.recentOrdersFilter || "new";
  const filtered = recent.filter((o) => mapOrderStatusBucket(o.status) === filter);
  list.innerHTML = filtered.length
    ? filtered.map((o) => `<div class="list-item"><span>${o.id} - ${o.customerName}</span><span class="muted">${o.status}</span></div>`).join("")
    : `<p class="muted">No ${filter} orders right now.</p>`;
}

function mapOrderStatusBucket(status) {
  const normalized = String(status || "").trim().toLowerCase();
  if (normalized.includes("deliver")) return "delivered";
  if (normalized.includes("process")) return "processing";
  if (normalized.includes("pend")) return "pending";
  return "new";
}

function renderOrderStatsChart() {
  if (typeof Chart === "undefined") return;
  const canvas = byId("orderStatsChart");
  if (!canvas) return;
  const statuses = ["Placed", "Processing", "Pending", "Delivered"];
  const counts = statuses.map(
    (status) => appState.orders.filter((order) => String(order.status || "").toLowerCase() === status.toLowerCase()).length
  );
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  if (orderStatsChartInstance) orderStatsChartInstance.destroy();
  orderStatsChartInstance = new Chart(ctx, {
    type: "bar",
    data: {
      labels: statuses,
      datasets: [
        {
          label: "Orders",
          data: counts,
          backgroundColor: ["#4361ee", "#7209b7", "#f77f00", "#06d6a0"],
          borderRadius: 8
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { display: false } },
      scales: { y: { beginAtZero: true, ticks: { precision: 0 } } }
    }
  });
}

function renderPaymentStatsChart() {
  if (typeof Chart === "undefined") return;
  const canvas = byId("paymentStatsChart");
  if (!canvas) return;
  const paidCount = appState.payments.filter((p) => String(p.status || "").toLowerCase() === "paid").length;
  const pendingCount = appState.payments.filter((p) => String(p.status || "").toLowerCase() !== "paid").length;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  if (paymentStatsChartInstance) paymentStatsChartInstance.destroy();
  paymentStatsChartInstance = new Chart(ctx, {
    type: "doughnut",
    data: {
      labels: ["Paid", "Pending"],
      datasets: [
        {
          data: [paidCount, pendingCount],
          backgroundColor: ["#06d6a0", "#f77f00"],
          borderWidth: 0
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      cutout: "70%",
      plugins: { legend: { position: "bottom" } }
    }
  });
}

function renderAdminInsights() {
  const salesContainer = byId("salesDynamics");
  if (salesContainer) {
    const monthBuckets = Array.from({ length: 12 }, () => 0);
    appState.orders.forEach((order) => {
      const d = new Date(order.date);
      if (!Number.isNaN(d.getTime())) {
        monthBuckets[d.getMonth()] += 1;
      }
    });
    const maxVal = Math.max(...monthBuckets, 1);
    salesContainer.innerHTML = monthBuckets
      .map((val) => {
        const h = Math.max(12, Math.round((val / maxVal) * 160));
        return `<div class="bar" style="height:${h}px" title="Orders: ${val}"></div>`;
      })
      .join("");
  }

  const finance = byId("financeOverview");
  if (finance) {
    const collected = appState.payments
      .filter((p) => String(p.status).toLowerCase() === "paid")
      .reduce((sum, p) => sum + Number(p.amount || 0), 0);
    const pending = appState.payments
      .filter((p) => String(p.status).toLowerCase() !== "paid")
      .reduce((sum, p) => sum + Number(p.amount || 0), 0);
    finance.innerHTML = `
      <div class="list-item"><span>Total Sales</span><span class="muted">${formatINR(appState.metrics.salesValue || 0)}</span></div>
      <div class="list-item"><span>Collected Payments</span><span class="muted">${formatINR(collected)}</span></div>
      <div class="list-item"><span>Pending Payments</span><span class="muted">${formatINR(pending)}</span></div>
      <div class="list-item"><span>Active Employees</span><span class="muted">${appState.employees.length}</span></div>
    `;
  }

  const customerTable = byId("customerOrderTable");
  if (customerTable) {
    const top = appState.orders.slice(0, 6);
    customerTable.innerHTML = top.length
      ? top
          .map(
            (o) =>
              `<div class="list-item"><span>${o.customerName}</span><span class="muted">${o.status}</span><span class="muted">${formatINR(o.lineAmount)}</span></div>`
          )
          .join("")
      : `<p class="muted">No order snapshot available.</p>`;
  }
}

function populateSelect(selectId, options, placeholder) {
  const select = byId(selectId);
  if (!select) return;
  const baseOption = `<option value="">${placeholder}</option>`;
  select.innerHTML = baseOption + options.map((o) => `<option value="${o.value}">${o.label}</option>`).join("");
}

function renderSelects() {
  const customerOptions = appState.customers.map((c) => ({ value: c.id, label: `${c.name} (${c.phone})` }));
  const productOptions = appState.products.map((p) => ({ value: p.id, label: `${p.name} - ${p.category || "Electronics"} (Stock: ${p.quantity})` }));
  const orderOptions = appState.orders.map((o) => ({ value: o.id, label: `${o.id} - ${o.status}` }));

  populateSelect("orderCustomer", customerOptions, "Select customer");
  populateSelect("orderProduct", productOptions, "Select product");
  populateSelect("paymentOrder", orderOptions, "Select order");
  populateSelect("followupCustomer", customerOptions, "Select customer");
  populateSelect("feedbackCustomer", customerOptions, "Select customer");
}

function renderAll() {
  renderEmployees();
  renderMetrics();
  renderCustomers();
  renderProducts();
  renderOrders();
  renderPayments();
  renderFollowups();
  renderFeedbacks();
  renderRecentOrders();
  renderAdminInsights();
  renderOrderStatsChart();
  renderPaymentStatsChart();
  renderSelects();
}

async function refreshAllData() {
  const [dashboard, employees, customers, products, orders, payments, followups, feedbacks] = await Promise.all([
    api("/api/dashboard"),
    api("/api/employees"),
    api("/api/customers"),
    api("/api/products"),
    api("/api/orders"),
    api("/api/payments"),
    api("/api/followups"),
    api("/api/feedbacks")
  ]);
  appState.metrics = dashboard.metrics;
  appState.employees = employees;
  appState.recentOrders = dashboard.recentOrders;
  appState.customers = customers;
  appState.products = products;
  appState.orders = orders;
  appState.payments = payments;
  appState.followups = followups;
  appState.feedbacks = feedbacks;
}

function setupListActions() {
  document.body.addEventListener("click", async (event) => {
    const button = event.target.closest("button[data-type]");
    if (!button) return;
    const { type, id } = button.dataset;

    await runAction(async () => {
      if (type === "customer-delete") {
        await api(`/api/customers/${id}`, { method: "DELETE" });
      } else if (type === "employee-delete") {
        await api(`/api/employees/${id}`, { method: "DELETE" });
      } else if (type === "product-delete") {
        await api(`/api/products/${id}`, { method: "DELETE" });
      } else if (type === "order-delete") {
        await api(`/api/orders/${id}`, { method: "DELETE" });
      } else if (type === "payment-delete") {
        await api(`/api/payments/${id}`, { method: "DELETE" });
      } else if (type === "followup-delete") {
        await api(`/api/followups/${id}`, { method: "DELETE" });
      } else if (type === "feedback-delete") {
        await api(`/api/feedbacks/${id}`, { method: "DELETE" });
      } else if (type === "customer-edit") {
        const customer = appState.customers.find((x) => x.id === id);
        if (!customer) return;
        const name = prompt("Customer name", customer.name);
        const phone = prompt("Phone number", customer.phone);
        const email = prompt("Email", customer.email || "");
        const address = prompt("Address", customer.address || "");
        if (!name || !phone) return;
        await api(`/api/customers/${id}`, { method: "PUT", body: JSON.stringify({ name, phone, email, address }) });
      } else if (type === "employee-edit") {
        const employee = appState.employees.find((x) => x.id === id);
        if (!employee) return;
        const name = prompt("Employee username", employee.name);
        const email = prompt("Employee email", employee.email);
        const password = prompt("New password (leave blank to keep same)", "");
        if (!name || !email) return;
        await api(`/api/employees/${id}`, { method: "PUT", body: JSON.stringify({ name, email, password }) });
      } else if (type === "product-edit") {
        const product = appState.products.find((x) => x.id === id);
        if (!product) return;
        const name = prompt("Product name", product.name);
        const category = prompt(`Category (${PRODUCT_CATEGORIES.join(", ")})`, product.category || "Electronics");
        const price = Number(prompt("Price", String(product.price)));
        const quantity = Number(prompt("Quantity", String(product.quantity)));
        if (!name || !category || !PRODUCT_CATEGORIES.includes(category) || Number.isNaN(price) || Number.isNaN(quantity)) {
          alert("Please use one of the allowed categories.");
          return;
        }
        await api(`/api/products/${id}`, { method: "PUT", body: JSON.stringify({ name, category, price, quantity }) });
      } else if (type === "order-edit") {
        const order = appState.orders.find((x) => x.id === id);
        if (!order) return;
        const status = prompt("Order status", order.status);
        if (!status) return;
        await api(`/api/orders/${id}`, { method: "PUT", body: JSON.stringify({ status }) });
      } else if (type === "payment-edit") {
        const payment = appState.payments.find((x) => x.id === id);
        if (!payment) return;
        const amount = Number(prompt("Amount", String(payment.amount)));
        const method = prompt("Payment method", payment.method);
        const status = prompt("Payment status", payment.status);
        if (Number.isNaN(amount) || !method || !status) return;
        await api(`/api/payments/${id}`, { method: "PUT", body: JSON.stringify({ amount, method, status }) });
      } else if (type === "followup-edit") {
        const followup = appState.followups.find((x) => x.id === id);
        if (!followup) return;
        const date = prompt("Follow-up date (YYYY-MM-DD)", followup.date);
        const note = prompt("Follow-up note", followup.note);
        const status = prompt("Follow-up status", followup.status || "Pending");
        if (!date || !note || !status) return;
        await api(`/api/followups/${id}`, { method: "PUT", body: JSON.stringify({ date, note, status }) });
      } else if (type === "feedback-edit") {
        const feedback = appState.feedbacks.find((x) => x.id === id);
        if (!feedback) return;
        const rating = Number(prompt("Rating (1-5)", String(feedback.rating)));
        const comment = prompt("Comment", feedback.comment);
        if (Number.isNaN(rating) || !comment) return;
        await api(`/api/feedbacks/${id}`, { method: "PUT", body: JSON.stringify({ rating, comment }) });
      }

      await refreshAllData();
      renderAll();
    });
  });
}

function initModernDashboardCharts() {
  if (typeof Chart === "undefined") return;
  const revenueCanvas = byId("revenueChart");
  const categoryCanvas = byId("categoryChart");
  if (!revenueCanvas || !categoryCanvas) return;

  Chart.defaults.font.family = "'Inter', sans-serif";
  Chart.defaults.color = "#6b7280";
  Chart.defaults.plugins.tooltip.backgroundColor = "rgba(31, 41, 55, 0.9)";
  Chart.defaults.plugins.tooltip.padding = 12;
  Chart.defaults.plugins.tooltip.cornerRadius = 8;
  Chart.defaults.plugins.tooltip.titleFont = { size: 14, weight: "bold" };
  Chart.defaults.plugins.tooltip.bodyFont = { size: 13 };

  const primaryColor = "#4361ee";
  const purple = "#7209b7";
  const orange = "#f77f00";
  const green = "#06d6a0";

  const revenueCtx = revenueCanvas.getContext("2d");
  if (!revenueCtx) return;
  const gradient = revenueCtx.createLinearGradient(0, 0, 0, 300);
  gradient.addColorStop(0, "#4361ee");
  gradient.addColorStop(1, "#4895ef");

  if (revenueChartInstance) revenueChartInstance.destroy();
  revenueChartInstance = new Chart(revenueCtx, {
    type: "bar",
    data: {
      labels: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"],
      datasets: [
        {
          label: "Revenue",
          data: [45000, 52000, 48000, 61000, 59000, 75000, 82000, 78000, 85000, 84590, 0, 0],
          backgroundColor: gradient,
          borderRadius: 6,
          borderSkipped: false,
          barThickness: "flex",
          maxBarThickness: 32
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false },
        tooltip: {
          callbacks: {
            label(context) {
              let label = context.dataset.label || "";
              if (label) label += ": ";
              if (context.parsed.y !== null) {
                label += formatINR(context.parsed.y);
              }
              return label;
            }
          }
        }
      },
      scales: {
        x: { grid: { display: false, drawBorder: false } },
        y: {
          grid: { color: "rgba(229, 231, 235, 0.5)", drawBorder: false, borderDash: [5, 5] },
          ticks: {
            callback(value) {
              return "₹" + value / 1000 + "k";
            }
          }
        }
      },
      animation: { duration: 2000, easing: "easeOutQuart" }
    }
  });

  const categoryCtx = categoryCanvas.getContext("2d");
  if (!categoryCtx) return;
  if (categoryChartInstance) categoryChartInstance.destroy();
  categoryChartInstance = new Chart(categoryCtx, {
    type: "doughnut",
    data: {
      labels: ["Electronics", "Accessories", "Software", "Services", "Home Appliances"],
      datasets: [
        {
          data: [36, 22, 18, 14, 10],
          backgroundColor: [primaryColor, purple, orange, green, "#2a9d8f"],
          borderWidth: 0,
          hoverOffset: 4
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      cutout: "75%",
      plugins: {
        legend: {
          position: "bottom",
          labels: {
            usePointStyle: true,
            padding: 20,
            font: { size: 13, family: "'Inter', sans-serif" }
          }
        },
        tooltip: {
          callbacks: {
            label(context) {
              return " " + context.label + ": " + context.parsed + "%";
            }
          }
        }
      },
      animation: {
        animateScale: true,
        animateRotate: true,
        duration: 2000,
        easing: "easeOutQuart"
      }
    }
  });

  const tabs = document.querySelectorAll(".tab-btn");
  tabs.forEach((tab) => {
    tab.addEventListener("click", () => {
      tabs.forEach((t) => t.classList.remove("active"));
      tab.classList.add("active");
      appState.recentOrdersFilter = tab.dataset.status || "new";
      renderRecentOrders();
    });
  });
}

function bootstrap() {
  if (!enforceAccessControl()) return;
  setActiveNav();
  setupAuth();
  setupTabs();
  setupCustomerForm();
  setupEmployeeForm();
  setupProductForm();
  setupOrderForm();
  setupPaymentForm();
  setupFollowupForm();
  setupFeedbackForm();
  setupReport();
  setupListActions();
  initModernDashboardCharts();
  if (currentPageKey()) {
    refreshAllData().then(renderAll).catch(() => {});
  }
}

bootstrap();

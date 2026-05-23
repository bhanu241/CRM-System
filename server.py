from datetime import datetime
from decimal import Decimal
import os
import uuid

from flask import Flask, Response, jsonify, request, send_from_directory
from flask_sqlalchemy import SQLAlchemy
from sqlalchemy.engine.url import make_url
from sqlalchemy import inspect, text
from dotenv import load_dotenv


BASE_DIR = os.path.abspath(os.path.dirname(__file__))
DEFAULT_DB = "sqlite:///" + os.path.join(BASE_DIR, "crm.db")

load_dotenv(os.path.join(BASE_DIR, ".env"))

app = Flask(__name__, static_folder=BASE_DIR, static_url_path="")
app.config["SQLALCHEMY_DATABASE_URI"] = os.getenv("DATABASE_URL", DEFAULT_DB)
app.config["SQLALCHEMY_TRACK_MODIFICATIONS"] = False

db = SQLAlchemy(app)
PRODUCT_CATEGORIES = ["Electronics", "Accessories", "Software", "Services", "Home Appliances"]


def gen_id(prefix: str) -> str:
    return f"{prefix}{uuid.uuid4().hex[:8].upper()}"


class User(db.Model):
    __tablename__ = "users"
    user_id = db.Column(db.String(20), primary_key=True)
    user_name = db.Column(db.String(120), nullable=False)
    email = db.Column(db.String(120), nullable=False)
    password = db.Column(db.String(120), nullable=False)
    role = db.Column(db.String(50), nullable=False, default="Admin")


class Employee(db.Model):
    __tablename__ = "employees"
    employee_id = db.Column(db.String(20), primary_key=True)
    employee_name = db.Column(db.String(120), nullable=False)
    email = db.Column(db.String(120), nullable=False)
    password = db.Column(db.String(120), nullable=False)
    user_id = db.Column(db.String(20), db.ForeignKey("users.user_id"), nullable=False, unique=True)
    status = db.Column(db.String(50), nullable=False, default="Active")


class Customer(db.Model):
    __tablename__ = "customers"
    customer_id = db.Column(db.String(20), primary_key=True)
    customer_name = db.Column(db.String(120), nullable=False)
    phone = db.Column(db.String(20), nullable=False)
    email = db.Column(db.String(120))
    address = db.Column(db.String(200))
    user_id = db.Column(db.String(20), db.ForeignKey("users.user_id"), nullable=False)


class Product(db.Model):
    __tablename__ = "products"
    product_id = db.Column(db.String(20), primary_key=True)
    product_name = db.Column(db.String(120), nullable=False)
    price = db.Column(db.Numeric(10, 2), nullable=False, default=0)
    quantity = db.Column(db.Integer, nullable=False, default=0)
    category = db.Column(db.String(80), nullable=False, default="Electronics")
    user_id = db.Column(db.String(20), db.ForeignKey("users.user_id"), nullable=False)


class Order(db.Model):
    __tablename__ = "orders"
    order_id = db.Column(db.String(20), primary_key=True)
    customer_id = db.Column(db.String(20), db.ForeignKey("customers.customer_id"), nullable=False)
    quantity = db.Column(db.Integer, nullable=False)
    date = db.Column(db.Date, nullable=False)
    status = db.Column(db.String(50), nullable=False, default="Placed")


class OrderProduct(db.Model):
    __tablename__ = "order_products"
    order_id = db.Column(db.String(20), db.ForeignKey("orders.order_id"), primary_key=True)
    product_id = db.Column(db.String(20), db.ForeignKey("products.product_id"), primary_key=True)


class Payment(db.Model):
    __tablename__ = "payments"
    payment_id = db.Column(db.String(20), primary_key=True)
    order_id = db.Column(db.String(20), db.ForeignKey("orders.order_id"), nullable=False, unique=True)
    amount = db.Column(db.Numeric(10, 2), nullable=False, default=0)
    payment_method = db.Column(db.String(60), nullable=False)
    status = db.Column(db.String(50), nullable=False, default="Pending")


class FollowUp(db.Model):
    __tablename__ = "followups"
    followup_id = db.Column(db.String(20), primary_key=True)
    customer_id = db.Column(db.String(20), db.ForeignKey("customers.customer_id"), nullable=False)
    followup_date = db.Column(db.Date, nullable=False)
    note = db.Column(db.String(300), nullable=False)
    status = db.Column(db.String(50), nullable=False, default="Pending")


class Feedback(db.Model):
    __tablename__ = "feedbacks"
    feedback_id = db.Column(db.String(20), primary_key=True)
    customer_id = db.Column(db.String(20), db.ForeignKey("customers.customer_id"), nullable=False)
    rating = db.Column(db.Integer, nullable=False)
    comment = db.Column(db.String(300), nullable=False)
    date = db.Column(db.Date, nullable=False)


def serialize_decimal(val: Decimal | None) -> float:
    return float(val or 0)


def db_connection_summary() -> dict:
    uri = app.config["SQLALCHEMY_DATABASE_URI"]
    try:
        u = make_url(uri)
    except Exception:
        return {"kind": "unknown", "detail": str(uri)[:120]}
    if u.drivername.startswith("sqlite"):
        return {"kind": "sqlite", "file": str(u.database)}
    return {
        "kind": "mysql" if "mysql" in u.drivername else u.drivername,
        "host": u.host,
        "port": u.port,
        "database": u.database,
    }


def ensure_user_u001_admin() -> None:
    """Customers FK to users.user_id = U001 — must exist or MySQL rejects inserts."""
    if User.query.get("U001"):
        return
    db.session.add(
        User(
            user_id="U001",
            user_name="admin",
            email="admin@crm.local",
            password="admin123",
            role="Admin",
        )
    )
    db.session.commit()


def init_db() -> None:
    db.create_all()
    ensure_product_category_column()
    ensure_user_u001_admin()
    if not User.query.filter_by(user_name="employee").first():
        employee = User(
            user_id="U002",
            user_name="employee",
            email="employee@crm.local",
            password="emp123",
            role="Employee",
        )
        db.session.add(employee)
    db.session.commit()

    user_employee = User.query.filter_by(user_name="employee", role="Employee").first()
    if user_employee and not Employee.query.filter_by(user_id=user_employee.user_id).first():
        employee_row = Employee(
            employee_id="E001",
            employee_name=user_employee.user_name,
            email=user_employee.email,
            password=user_employee.password,
            user_id=user_employee.user_id,
            status="Active",
        )
        db.session.add(employee_row)
    db.session.commit()


def ensure_product_category_column() -> None:
    """Lightweight migration for existing DBs that miss products.category."""
    inspector = inspect(db.engine)
    columns = {col["name"] for col in inspector.get_columns("products")}
    if "category" in columns:
        return
    with db.engine.connect() as conn:
        conn.execute(text("ALTER TABLE products ADD COLUMN category VARCHAR(80) DEFAULT 'Electronics'"))
        conn.commit()


@app.get("/api/health/db")
def health_db():
    summary = db_connection_summary()
    try:
        summary["customerRowCount"] = Customer.query.count()
        summary["userRowCount"] = User.query.count()
        summary["hasUserU001"] = User.query.get("U001") is not None
    except Exception as exc:
        summary["readError"] = str(exc)
    if summary.get("kind") == "sqlite":
        summary["note"] = (
            "Data is in SQLite file (see 'file'), not in MySQL Workbench. "
            "Set DATABASE_URL to mysql+pymysql://... before python server.py to use MySQL."
        )
    else:
        summary["note"] = (
            f"In Workbench run: USE `{summary.get('database')}`; SELECT * FROM customers;"
        )
    return jsonify(summary)


@app.route("/")
def root():
    return send_from_directory(BASE_DIR, "index.html")


@app.route("/<path:path>")
def static_files(path: str):
    return send_from_directory(BASE_DIR, path)


@app.post("/api/login")
def login():
    payload = request.get_json() or {}
    username = (payload.get("username") or "").strip()
    password = (payload.get("password") or "").strip()
    role = (payload.get("role") or "").strip()
    user = User.query.filter_by(user_name=username, password=password).first()
    if not user:
        return jsonify({"ok": False, "message": "Invalid credentials"}), 401
    return jsonify({"ok": True, "user": {"user_id": user.user_id, "user_name": user.user_name, "role": user.role}})


@app.get("/api/customers")
def get_customers():
    items = Customer.query.order_by(Customer.customer_name.asc()).all()
    return jsonify(
        [
            {
                "id": c.customer_id,
                "name": c.customer_name,
                "phone": c.phone,
                "email": c.email or "",
                "address": c.address or "",
            }
            for c in items
        ]
    )


@app.get("/api/employees")
def get_employees():
    employees = Employee.query.order_by(Employee.employee_name.asc()).all()
    return jsonify(
        [
            {
                "id": e.employee_id,
                "name": e.employee_name,
                "email": e.email,
                "role": "Employee",
                "status": e.status,
                "userId": e.user_id,
            }
            for e in employees
        ]
    )


@app.post("/api/employees")
def create_employee():
    payload = request.get_json() or {}
    name = (payload.get("name") or "").strip()
    email = (payload.get("email") or "").strip()
    password = (payload.get("password") or "").strip()
    if not name or not email or not password:
        return jsonify({"message": "Name, email and password are required"}), 400
    if User.query.filter_by(user_name=name).first():
        return jsonify({"message": "Username already exists"}), 400
    user_id = gen_id("U")
    employee_user = User(
        user_id=user_id,
        user_name=name,
        email=email,
        password=password,
        role="Employee",
    )
    employee = Employee(
        employee_id=gen_id("E"),
        employee_name=name,
        email=email,
        password=password,
        user_id=user_id,
        status="Active",
    )
    try:
        db.session.add(employee_user)
        # Ensure parent row exists before inserting Employee (MySQL FK).
        db.session.flush()
        db.session.add(employee)
        db.session.commit()
    except Exception as exc:
        db.session.rollback()
        return jsonify({"message": f"Database error: {exc}"}), 500
    return jsonify({"ok": True, "employeeId": employee.employee_id}), 201


@app.put("/api/employees/<employee_id>")
def update_employee(employee_id: str):
    employee = Employee.query.get(employee_id)
    if not employee:
        return jsonify({"message": "Employee not found"}), 404
    payload = request.get_json() or {}
    employee.employee_name = (payload.get("name") or employee.employee_name).strip()
    employee.email = (payload.get("email") or employee.email).strip()
    password = (payload.get("password") or "").strip()
    if password:
        employee.password = password
    user = User.query.get(employee.user_id)
    if user:
        user.user_name = employee.employee_name
        user.email = employee.email
        if password:
            user.password = password
    if not employee.employee_name or not employee.email:
        return jsonify({"message": "Name and email are required"}), 400
    db.session.commit()
    return jsonify({"ok": True})


@app.delete("/api/employees/<employee_id>")
def delete_employee(employee_id: str):
    employee = Employee.query.get(employee_id)
    if not employee:
        return jsonify({"message": "Employee not found"}), 404
    user = User.query.get(employee.user_id)
    db.session.delete(employee)
    if user:
        db.session.delete(user)
    db.session.commit()
    return jsonify({"ok": True})


@app.post("/api/customers")
def create_customer():
    payload = request.get_json() or {}
    customer = Customer(
        customer_id=gen_id("C"),
        customer_name=(payload.get("name") or "").strip(),
        phone=(payload.get("phone") or "").strip(),
        email=(payload.get("email") or "").strip(),
        address=(payload.get("address") or "").strip(),
        user_id="U001",
    )
    if not customer.customer_name or not customer.phone:
        return jsonify({"message": "Name and phone are required"}), 400
    ensure_user_u001_admin()
    try:
        db.session.add(customer)
        db.session.commit()
    except Exception as exc:
        db.session.rollback()
        return jsonify({"message": f"Database error: {exc}"}), 500
    return jsonify({"ok": True, "customerId": customer.customer_id}), 201


@app.put("/api/customers/<customer_id>")
def update_customer(customer_id: str):
    customer = Customer.query.get(customer_id)
    if not customer:
        return jsonify({"message": "Customer not found"}), 404
    payload = request.get_json() or {}
    customer.customer_name = (payload.get("name") or customer.customer_name).strip()
    customer.phone = (payload.get("phone") or customer.phone).strip()
    customer.email = (payload.get("email") or customer.email or "").strip()
    customer.address = (payload.get("address") or customer.address or "").strip()
    if not customer.customer_name or not customer.phone:
        return jsonify({"message": "Name and phone are required"}), 400
    try:
        db.session.commit()
    except Exception as exc:
        db.session.rollback()
        return jsonify({"message": f"Database error: {exc}"}), 500
    return jsonify({"ok": True})


@app.delete("/api/customers/<customer_id>")
def delete_customer(customer_id: str):
    customer = Customer.query.get(customer_id)
    if not customer:
        return jsonify({"message": "Customer not found"}), 404
    has_orders = Order.query.filter_by(customer_id=customer_id).first()
    has_followups = FollowUp.query.filter_by(customer_id=customer_id).first()
    has_feedbacks = Feedback.query.filter_by(customer_id=customer_id).first()
    if has_orders or has_followups or has_feedbacks:
        return jsonify({"message": "Cannot delete customer with related records"}), 400
    db.session.delete(customer)
    db.session.commit()
    return jsonify({"ok": True})


@app.get("/api/products")
def get_products():
    items = Product.query.order_by(Product.product_name.asc()).all()
    return jsonify(
        [
            {
                "id": p.product_id,
                "name": p.product_name,
                "price": serialize_decimal(p.price),
                "quantity": p.quantity,
                "category": p.category if p.category in PRODUCT_CATEGORIES else "Electronics",
            }
            for p in items
        ]
    )


@app.post("/api/products")
def create_product():
    payload = request.get_json() or {}
    name = (payload.get("name") or "").strip()
    category = (payload.get("category") or "").strip()
    price = payload.get("price", 0)
    quantity = payload.get("quantity", 0)
    if category not in PRODUCT_CATEGORIES:
        return jsonify({"message": f"Category must be one of: {', '.join(PRODUCT_CATEGORIES)}"}), 400
    if not name:
        return jsonify({"message": "Product name is required"}), 400
    product = Product(
        product_id=gen_id("P"),
        product_name=name,
        price=price,
        quantity=int(quantity),
        category=category,
        user_id="U001",
    )
    db.session.add(product)
    db.session.commit()
    return jsonify({"ok": True}), 201


@app.put("/api/products/<product_id>")
def update_product(product_id: str):
    product = Product.query.get(product_id)
    if not product:
        return jsonify({"message": "Product not found"}), 404
    payload = request.get_json() or {}
    name = (payload.get("name") or product.product_name).strip()
    category = (payload.get("category") or product.category or "Electronics").strip()
    price = payload.get("price", product.price)
    quantity = int(payload.get("quantity", product.quantity))
    if category not in PRODUCT_CATEGORIES:
        return jsonify({"message": f"Category must be one of: {', '.join(PRODUCT_CATEGORIES)}"}), 400
    if not name or quantity < 0:
        return jsonify({"message": "Invalid product data"}), 400
    product.product_name = name
    product.price = price
    product.quantity = quantity
    product.category = category
    db.session.commit()
    return jsonify({"ok": True})


@app.delete("/api/products/<product_id>")
def delete_product(product_id: str):
    product = Product.query.get(product_id)
    if not product:
        return jsonify({"message": "Product not found"}), 404
    has_order_map = OrderProduct.query.filter_by(product_id=product_id).first()
    if has_order_map:
        return jsonify({"message": "Cannot delete product used in orders"}), 400
    db.session.delete(product)
    db.session.commit()
    return jsonify({"ok": True})


@app.get("/api/orders")
def get_orders():
    rows = (
        db.session.query(Order, Customer, Product)
        .join(Customer, Customer.customer_id == Order.customer_id)
        .join(OrderProduct, OrderProduct.order_id == Order.order_id)
        .join(Product, Product.product_id == OrderProduct.product_id)
        .order_by(Order.date.desc())
        .all()
    )
    return jsonify(
        [
            {
                "id": order.order_id,
                "customerId": customer.customer_id,
                "customerName": customer.customer_name,
                "productId": product.product_id,
                "productName": product.product_name,
                "quantity": order.quantity,
                "status": order.status,
                "date": order.date.isoformat(),
                "lineAmount": float(product.price * order.quantity),
            }
            for order, customer, product in rows
        ]
    )


@app.post("/api/orders")
def create_order():
    payload = request.get_json() or {}
    customer_id = payload.get("customerId")
    product_id = payload.get("productId")
    quantity = int(payload.get("quantity", 0))
    status = (payload.get("status") or "Placed").strip()

    customer = Customer.query.get(customer_id)
    product = Product.query.get(product_id)
    if not customer or not product:
        return jsonify({"message": "Customer or product not found"}), 404
    if quantity < 1:
        return jsonify({"message": "Quantity must be at least 1"}), 400
    if product.quantity < quantity:
        return jsonify({"message": "Insufficient stock"}), 400

    product.quantity -= quantity
    order = Order(
        order_id=gen_id("O"),
        customer_id=customer_id,
        quantity=quantity,
        date=datetime.utcnow().date(),
        status=status,
    )
    db.session.add(order)
    db.session.flush()
    db.session.add(OrderProduct(order_id=order.order_id, product_id=product_id))
    db.session.commit()
    return jsonify({"ok": True}), 201


@app.put("/api/orders/<order_id>")
def update_order(order_id: str):
    order = Order.query.get(order_id)
    if not order:
        return jsonify({"message": "Order not found"}), 404
    payload = request.get_json() or {}
    status = (payload.get("status") or order.status).strip()
    if not status:
        return jsonify({"message": "Status is required"}), 400
    order.status = status
    db.session.commit()
    return jsonify({"ok": True})


@app.delete("/api/orders/<order_id>")
def delete_order(order_id: str):
    order = Order.query.get(order_id)
    if not order:
        return jsonify({"message": "Order not found"}), 404
    mapping = OrderProduct.query.filter_by(order_id=order_id).first()
    if mapping:
        product = Product.query.get(mapping.product_id)
        if product:
            product.quantity += order.quantity
        db.session.delete(mapping)
    payment = Payment.query.filter_by(order_id=order_id).first()
    if payment:
        db.session.delete(payment)
    db.session.delete(order)
    db.session.commit()
    return jsonify({"ok": True})


@app.get("/api/payments")
def get_payments():
    items = Payment.query.order_by(Payment.payment_id.desc()).all()
    return jsonify(
        [
            {
                "id": p.payment_id,
                "orderId": p.order_id,
                "amount": serialize_decimal(p.amount),
                "method": p.payment_method,
                "status": p.status,
            }
            for p in items
        ]
    )


@app.post("/api/payments")
def create_payment():
    payload = request.get_json() or {}
    order_id = payload.get("orderId")
    order = Order.query.get(order_id)
    if not order:
        return jsonify({"message": "Order not found"}), 404
    if Payment.query.filter_by(order_id=order_id).first():
        return jsonify({"message": "Payment already exists for this order"}), 400
    payment = Payment(
        payment_id=gen_id("PAY"),
        order_id=order_id,
        amount=payload.get("amount", 0),
        payment_method=(payload.get("method") or "").strip(),
        status=(payload.get("status") or "Pending").strip(),
    )
    if not payment.payment_method:
        return jsonify({"message": "Payment method is required"}), 400
    db.session.add(payment)
    db.session.commit()
    return jsonify({"ok": True}), 201


@app.put("/api/payments/<payment_id>")
def update_payment(payment_id: str):
    payment = Payment.query.get(payment_id)
    if not payment:
        return jsonify({"message": "Payment not found"}), 404
    payload = request.get_json() or {}
    payment.amount = payload.get("amount", payment.amount)
    payment.payment_method = (payload.get("method") or payment.payment_method).strip()
    payment.status = (payload.get("status") or payment.status).strip()
    if not payment.payment_method:
        return jsonify({"message": "Payment method is required"}), 400
    db.session.commit()
    return jsonify({"ok": True})


@app.delete("/api/payments/<payment_id>")
def delete_payment(payment_id: str):
    payment = Payment.query.get(payment_id)
    if not payment:
        return jsonify({"message": "Payment not found"}), 404
    db.session.delete(payment)
    db.session.commit()
    return jsonify({"ok": True})


@app.get("/api/followups")
def get_followups():
    rows = (
        db.session.query(FollowUp, Customer)
        .join(Customer, Customer.customer_id == FollowUp.customer_id)
        .order_by(FollowUp.followup_date.asc())
        .all()
    )
    return jsonify(
        [
            {
                "id": f.followup_id,
                "customerId": c.customer_id,
                "customerName": c.customer_name,
                "date": f.followup_date.isoformat(),
                "note": f.note,
                "status": f.status,
            }
            for f, c in rows
        ]
    )


@app.post("/api/followups")
def create_followup():
    payload = request.get_json() or {}
    customer_id = payload.get("customerId")
    customer = Customer.query.get(customer_id)
    if not customer:
        return jsonify({"message": "Customer not found"}), 404
    date_str = (payload.get("date") or "").strip()
    note = (payload.get("note") or "").strip()
    if not date_str or not note:
        return jsonify({"message": "Date and note are required"}), 400
    followup = FollowUp(
        followup_id=gen_id("F"),
        customer_id=customer_id,
        followup_date=datetime.fromisoformat(date_str).date(),
        note=note,
        status="Pending",
    )
    db.session.add(followup)
    db.session.commit()
    return jsonify({"ok": True}), 201


@app.put("/api/followups/<followup_id>")
def update_followup(followup_id: str):
    followup = FollowUp.query.get(followup_id)
    if not followup:
        return jsonify({"message": "Follow-up not found"}), 404
    payload = request.get_json() or {}
    date_str = (payload.get("date") or followup.followup_date.isoformat()).strip()
    followup.followup_date = datetime.fromisoformat(date_str).date()
    followup.note = (payload.get("note") or followup.note).strip()
    followup.status = (payload.get("status") or followup.status).strip()
    if not followup.note:
        return jsonify({"message": "Note is required"}), 400
    db.session.commit()
    return jsonify({"ok": True})


@app.delete("/api/followups/<followup_id>")
def delete_followup(followup_id: str):
    followup = FollowUp.query.get(followup_id)
    if not followup:
        return jsonify({"message": "Follow-up not found"}), 404
    db.session.delete(followup)
    db.session.commit()
    return jsonify({"ok": True})


@app.get("/api/feedbacks")
def get_feedbacks():
    rows = (
        db.session.query(Feedback, Customer)
        .join(Customer, Customer.customer_id == Feedback.customer_id)
        .order_by(Feedback.date.desc())
        .all()
    )
    return jsonify(
        [
            {
                "id": f.feedback_id,
                "customerId": c.customer_id,
                "customerName": c.customer_name,
                "rating": f.rating,
                "comment": f.comment,
                "date": f.date.isoformat(),
            }
            for f, c in rows
        ]
    )


@app.post("/api/feedbacks")
def create_feedback():
    payload = request.get_json() or {}
    customer_id = payload.get("customerId")
    customer = Customer.query.get(customer_id)
    if not customer:
        return jsonify({"message": "Customer not found"}), 404
    feedback = Feedback(
        feedback_id=gen_id("FB"),
        customer_id=customer_id,
        rating=int(payload.get("rating", 0)),
        comment=(payload.get("comment") or "").strip(),
        date=datetime.utcnow().date(),
    )
    if feedback.rating < 1 or feedback.rating > 5 or not feedback.comment:
        return jsonify({"message": "Valid rating (1-5) and comment are required"}), 400
    db.session.add(feedback)
    db.session.commit()
    return jsonify({"ok": True}), 201


@app.put("/api/feedbacks/<feedback_id>")
def update_feedback(feedback_id: str):
    feedback = Feedback.query.get(feedback_id)
    if not feedback:
        return jsonify({"message": "Feedback not found"}), 404
    payload = request.get_json() or {}
    feedback.rating = int(payload.get("rating", feedback.rating))
    feedback.comment = (payload.get("comment") or feedback.comment).strip()
    if feedback.rating < 1 or feedback.rating > 5 or not feedback.comment:
        return jsonify({"message": "Valid rating (1-5) and comment are required"}), 400
    db.session.commit()
    return jsonify({"ok": True})


@app.delete("/api/feedbacks/<feedback_id>")
def delete_feedback(feedback_id: str):
    feedback = Feedback.query.get(feedback_id)
    if not feedback:
        return jsonify({"message": "Feedback not found"}), 404
    db.session.delete(feedback)
    db.session.commit()
    return jsonify({"ok": True})


@app.get("/api/dashboard")
def dashboard():
    customer_count = Customer.query.count()
    product_count = Product.query.count()
    order_count = Order.query.count()
    sales_rows = (
        db.session.query(Product.price, Product.quantity)
        .all()
    )
    sales_value = sum([float(price * qty) for price, qty in sales_rows])
    recent_orders = (
        db.session.query(Order, Customer)
        .join(Customer, Customer.customer_id == Order.customer_id)
        .order_by(Order.date.desc())
        .limit(5)
        .all()
    )
    return jsonify(
        {
            "metrics": {
                "customers": customer_count,
                "products": product_count,
                "orders": order_count,
                "employees": Employee.query.count(),
                "salesValue": round(sales_value, 2),
            },
            "recentOrders": [
                {"id": o.order_id, "customerName": c.customer_name, "status": o.status}
                for o, c in recent_orders
            ],
        }
    )


@app.get("/api/reports/summary")
def report_summary():
    feedback_items = Feedback.query.all()
    avg_rating = 0
    if feedback_items:
        avg_rating = round(sum(item.rating for item in feedback_items) / len(feedback_items), 2)
    sales_rows = (
        db.session.query(Product.price, Product.quantity)
        .all()
    )
    sales_value = round(sum([float(price * qty) for price, qty in sales_rows]), 2)
    return jsonify(
        {
            "date": datetime.now().isoformat(timespec="seconds"),
            "totalCustomers": Customer.query.count(),
            "totalProducts": Product.query.count(),
            "totalOrders": Order.query.count(),
            "totalPayments": Payment.query.count(),
            "totalFollowups": FollowUp.query.count(),
            "averageFeedbackRating": avg_rating,
            "estimatedSalesValue": sales_value,
        }
    )


@app.get("/api/reports/summary.csv")
def report_summary_csv():
    payload = report_summary().get_json()
    headers = list(payload.keys())
    values = [str(payload[key]) for key in headers]
    csv_content = ",".join(headers) + "\n" + ",".join(values) + "\n"
    return Response(
        csv_content,
        mimetype="text/csv",
        headers={"Content-Disposition": "attachment; filename=crm-summary-report.csv"},
    )


if __name__ == "__main__":
    info = db_connection_summary()
    print("\n" + "=" * 60)
    print("CRM DATABASE (data is saved HERE — Workbench must match this)")
    print("=" * 60)
    print(f"  {info}")
    print(f"  Full URI: {app.config['SQLALCHEMY_DATABASE_URI']}")
    print("  Check in browser: http://127.0.0.1:5000/api/health/db")
    print("=" * 60 + "\n")
    with app.app_context():
        init_db()
    app.run(host="127.0.0.1", port=5000, debug=True)

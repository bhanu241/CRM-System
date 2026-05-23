CREATE DATABASE IF NOT EXISTS crm_db;

USE crm_db;

CREATE TABLE IF NOT EXISTS users (
    user_id VARCHAR(20) PRIMARY KEY,
    user_name VARCHAR(120) NOT NULL,
    email VARCHAR(120) NOT NULL,
    password VARCHAR(120) NOT NULL,
    role VARCHAR(50) NOT NULL DEFAULT 'Admin'
);

CREATE TABLE IF NOT EXISTS employees (
    employee_id VARCHAR(20) PRIMARY KEY,
    employee_name VARCHAR(120) NOT NULL,
    email VARCHAR(120) NOT NULL,
    password VARCHAR(120) NOT NULL,
    user_id VARCHAR(20) NOT NULL UNIQUE,
    status VARCHAR(50) NOT NULL DEFAULT 'Active',
    CONSTRAINT fk_employees_user FOREIGN KEY (user_id) REFERENCES users (user_id)
);

CREATE TABLE IF NOT EXISTS customers (
    customer_id VARCHAR(20) PRIMARY KEY,
    customer_name VARCHAR(120) NOT NULL,
    phone VARCHAR(20) NOT NULL,
    email VARCHAR(120),
    address VARCHAR(200),
    user_id VARCHAR(20) NOT NULL,
    CONSTRAINT fk_customers_user FOREIGN KEY (user_id) REFERENCES users (user_id)
);

CREATE TABLE IF NOT EXISTS products (
    product_id VARCHAR(20) PRIMARY KEY,
    product_name VARCHAR(120) NOT NULL,
    price DECIMAL(10, 2) NOT NULL DEFAULT 0,
    quantity INT NOT NULL DEFAULT 0,
    user_id VARCHAR(20) NOT NULL,
    CONSTRAINT fk_products_user FOREIGN KEY (user_id) REFERENCES users (user_id)
);

CREATE TABLE IF NOT EXISTS orders (
    order_id VARCHAR(20) PRIMARY KEY,
    customer_id VARCHAR(20) NOT NULL,
    quantity INT NOT NULL,
    date DATE NOT NULL,
    status VARCHAR(50) NOT NULL DEFAULT 'Placed',
    CONSTRAINT fk_orders_customer FOREIGN KEY (customer_id) REFERENCES customers (customer_id)
);

CREATE TABLE IF NOT EXISTS order_products (
    order_id VARCHAR(20) NOT NULL,
    product_id VARCHAR(20) NOT NULL,
    PRIMARY KEY (order_id, product_id),
    CONSTRAINT fk_order_products_order FOREIGN KEY (order_id) REFERENCES orders (order_id),
    CONSTRAINT fk_order_products_product FOREIGN KEY (product_id) REFERENCES products (product_id)
);

CREATE TABLE IF NOT EXISTS payments (
    payment_id VARCHAR(20) PRIMARY KEY,
    order_id VARCHAR(20) NOT NULL UNIQUE,
    amount DECIMAL(10, 2) NOT NULL DEFAULT 0,
    payment_method VARCHAR(60) NOT NULL,
    status VARCHAR(50) NOT NULL DEFAULT 'Pending',
    CONSTRAINT fk_payments_order FOREIGN KEY (order_id) REFERENCES orders (order_id)
);

CREATE TABLE IF NOT EXISTS followups (
    followup_id VARCHAR(20) PRIMARY KEY,
    customer_id VARCHAR(20) NOT NULL,
    followup_date DATE NOT NULL,
    note VARCHAR(300) NOT NULL,
    status VARCHAR(50) NOT NULL DEFAULT 'Pending',
    CONSTRAINT fk_followups_customer FOREIGN KEY (customer_id) REFERENCES customers (customer_id)
);

CREATE TABLE IF NOT EXISTS feedbacks (
    feedback_id VARCHAR(20) PRIMARY KEY,
    customer_id VARCHAR(20) NOT NULL,
    rating INT NOT NULL,
    comment VARCHAR(300) NOT NULL,
    date DATE NOT NULL,
    CONSTRAINT fk_feedbacks_customer FOREIGN KEY (customer_id) REFERENCES customers (customer_id)
);

INSERT INTO
    users (
        user_id,
        user_name,
        email,
        password,
        role
    )
VALUES (
        'U001',
        'admin',
        'admin@crm.local',
        'admin123',
        'Admin'
    )
ON DUPLICATE KEY UPDATE
    user_name = VALUES(user_name);

INSERT INTO
    users (
        user_id,
        user_name,
        email,
        password,
        role
    )
VALUES (
        'U002',
        'employee',
        'employee@crm.local',
        'emp123',
        'Employee'
    )
ON DUPLICATE KEY UPDATE
    user_name = VALUES(user_name);

INSERT INTO
    employees (
        employee_id,
        employee_name,
        email,
        password,
        user_id,
        status
    )
VALUES (
        'E001',
        'employee',
        'employee@crm.local',
        'emp123',
        'U002',
        'Active'
    )
ON DUPLICATE KEY UPDATE
    employee_name = VALUES(employee_name);
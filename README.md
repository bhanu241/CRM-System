# Small Business CRM (Full Stack)

This CRM project is implemented from your Software Engineering report requirements with a full-stack web architecture.

## Implemented Modules

- User login/logout
- Dashboard metrics and recent orders
- Customer management
- Product management
- Order management (with stock updates)
- Payment tracking
- Follow-up reminder tracking
- Customer feedback tracking
- Report generation
- Edit/Delete support for all records
- CSV report export

## Technology

- Frontend: HTML, CSS, JavaScript
- Backend: Flask (Python)
- ORM: Flask-SQLAlchemy
- Database: SQLite by default, MySQL-ready via `DATABASE_URL`

## Setup and Run

1. Open terminal in project folder.
2. Install dependencies:
   - `pip install -r requirements.txt`
3. Start server:
   - `python server.py`
4. Open:
   - `http://127.0.0.1:5000`

## Default Login

- Username: `admin`
- Password: `admin123`

## MySQL Configuration (Optional)

Set environment variable before running:

- `DATABASE_URL=mysql+pymysql://root:password@localhost:3306/crm_db`

Then run `python server.py` again. Tables are auto-created at startup.

## Optional Manual MySQL Setup

You can directly create schema with:

- `schema.sql`

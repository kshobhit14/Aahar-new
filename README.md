# Aahar-new
# Aahar – Setup Instructions

## ✅ Fixed Issues
1. `express.static` now runs AFTER session middleware (cookies work correctly)
2. All API calls use relative URLs (`/api/...`) instead of `localhost:3000`
3. Dashboard session check redirects silently without alert popups
4. Login successfully redirects to dashboard

## 🚀 How to Run

### Step 1: Install dependencies
```bash
cd AAHAR_OLD
npm install
```

### Step 2: Make sure MySQL is running and auth_db exists with tables
```sql
USE auth_db;
-- Run Aahar_sql.sql if tables don't exist
```

### Step 3: Start the server
```bash
node app.js
```

### Step 4: Open in browser
```
http://localhost:3000
```
⚠️ NEVER open HTML files directly (file:// protocol blocks cookies)
Always use http://localhost:3000

## 📋 Flow
1. Open http://localhost:3000
2. Click Sign Up → create account
3. Login → redirects to dashboard automatically
4. Dashboard shows your BMI, reports, and meal plan

require('dotenv').config();
const express = require('express');
const mysql = require('mysql2');
const session = require('express-session');
const bcrypt = require('bcryptjs');
const cors = require("cors");
const path = require("path");

const app = express();

// ==========================================
// ⚙️ MIDDLEWARE CONFIGURATION
// ==========================================
app.use(cors({
    origin: true,
    credentials: true,
    methods: ['GET', 'POST', 'OPTIONS'],
    allowedHeaders: ['Content-Type']
}));

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// ✅ SESSION MUST BE BEFORE express.static
// This ensures cookies are set before any HTML file is served
app.use(session({
    secret: 'aahar-secret-2026-strong-key-change-this',
    resave: false,
    saveUninitialized: false,
    cookie: {
        secure: false,
        httpOnly: true,
        sameSite: 'lax',
        maxAge: 1000 * 60 * 60 * 24 * 7
    }
}));

// ✅ Serve static HTML/CSS/JS files AFTER session is set up
app.use(express.static(path.join(__dirname)));

// ==========================================
// 🗄️ DATABASE CONNECTION
// ==========================================
const db = mysql.createConnection({
    host: process.env.DB_HOST || '127.0.0.1',
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '1234',
    database: process.env.DB_NAME || 'auth_db',
    port: process.env.DB_PORT || 3306
});

db.connect(err => {
    if (err) {
        console.error("❌ MySQL Error:", err.message);
        return;
    }
    console.log("✅ MySQL Connected successfully");
});

// ==========================================
// 🔐 AUTHENTICATION ROUTES
// ==========================================

// REGISTER
app.post('/register', async (req, res) => {
    const { username, email, password } = req.body;
    if (!username || !email || !password) {
        return res.status(400).send("All fields are required");
    }
    try {
        const [existing] = await db.promise().query("SELECT * FROM users WHERE email = ?", [email]);
        if (existing.length > 0) {
            return res.status(409).send("Account already exists");
        }
        const hashedPassword = await bcrypt.hash(password, 10);
        await db.promise().query(
            "INSERT INTO users (username, email, password) VALUES (?, ?, ?)",
            [username, email, hashedPassword]
        );
        res.send("Registration successful");
    } catch (err) {
        console.error("Registration error:", err);
        res.status(500).send("Server error");
    }
});

// LOGIN
app.post('/login', async (req, res) => {
    const { email, password } = req.body;
    if (!email || !password) {
        return res.status(400).send("Email and password required");
    }
    try {
        const [results] = await db.promise().query(
            "SELECT id, username, email, password FROM users WHERE email = ?", [email]
        );
        if (results.length === 0) {
            return res.status(404).send("Account does not exist");
        }
        const user = results[0];
        const match = await bcrypt.compare(password, user.password);
        if (match) {
            req.session.user = {
                id: user.id,
                username: user.username,
                email: user.email
            };
            req.session.save((err) => {
                if (err) {
                    console.error("Session save error:", err);
                    return res.status(500).send("Session error");
                }
                res.send("Login successful");
            });
        } else {
            res.status(401).send("Invalid password");
        }
    } catch (err) {
        console.error("Login error:", err);
        res.status(500).send("Server error");
    }
});

// CHECK LOGGED IN USER
app.get('/api/me', (req, res) => {
    if (req.session && req.session.user) {
        res.json({ loggedIn: true, user: req.session.user });
    } else {
        res.json({ loggedIn: false });
    }
});

// LOGOUT
app.post('/api/logout', (req, res) => {
    req.session.destroy((err) => {
        if (err) return res.status(500).send("Could not log out.");
        res.clearCookie('connect.sid');
        res.send("Logged out successfully");
    });
});

// ==========================================
// 📊 APP DATA ROUTES
// ==========================================

// 1. SAVE METRICS
app.post('/api/save-metrics', async (req, res) => {
    if (!req.session || !req.session.user) return res.status(401).send("Unauthorized");
    const { gender, activity_level, age, weight, height, bmi, maintenance_cals, bmi_category } = req.body;
    const userId = req.session.user.id;
    try {
        await db.promise().query(
            `INSERT INTO user_metrics (user_id, gender, activity_level, age, weight, height, bmi, maintenance_cals, bmi_category)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [userId, gender || null, activity_level || null, age, weight, height, bmi, maintenance_cals, bmi_category]
        );
        res.send("Metrics saved successfully!");
    } catch (err) {
        console.error("Save metrics error:", err);
        res.status(500).send("Database error: " + err.message);
    }
});

// 2. GET DASHBOARD DATA
app.get('/api/dashboard-data', async (req, res) => {
    if (!req.session || !req.session.user) return res.status(401).send("Unauthorized");
    const userId = req.session.user.id;
    try {
        const [[metrics]] = await db.promise().query(
            "SELECT * FROM user_metrics WHERE user_id = ? ORDER BY created_at DESC LIMIT 1", [userId]
        );
        const [reports] = await db.promise().query(
            "SELECT * FROM user_reports WHERE user_id = ? ORDER BY report_date DESC LIMIT 5", [userId]
        );
        const [mealPlans] = await db.promise().query(
            "SELECT * FROM user_meal_plans WHERE user_id = ? ORDER BY created_at DESC LIMIT 1", [userId]
        );
        res.json({
            metrics: metrics || null,
            latest_reports: reports,
            active_meal_plan: mealPlans.length > 0 ? mealPlans[0] : null
        });
    } catch (err) {
        console.error("Dashboard fetch error:", err);
        res.status(500).send("Server error fetching dashboard data");
    }
});

// 3. SAVE BLOOD REPORT
app.post('/api/save-report', async (req, res) => {
    if (!req.session || !req.session.user) return res.status(401).send("Unauthorized");
    const { deficiencies, notes } = req.body;
    const userId = req.session.user.id;
    try {
        await db.promise().query(
            "INSERT INTO user_reports (user_id, deficiencies, notes) VALUES (?, ?, ?)",
            [userId, JSON.stringify(deficiencies), notes || ""]
        );
        res.send("Blood report saved successfully!");
    } catch (err) {
        console.error("Save report error:", err);
        res.status(500).send("Server error while saving report");
    }
});

// 4. SAVE MEAL PLAN
app.post('/api/save-plan', async (req, res) => {
    if (!req.session || !req.session.user) return res.status(401).send("Unauthorized");
    const userId = req.session.user.id;
    const { target_calories, preference, plan_data } = req.body;
    try {
        const stringifiedPlan = JSON.stringify(plan_data);
        await db.promise().query(
            `INSERT INTO user_meal_plans (user_id, target_calories, preference, plan_data)
             VALUES (?, ?, ?, ?)
             ON DUPLICATE KEY UPDATE
             target_calories = VALUES(target_calories),
             preference = VALUES(preference),
             plan_data = VALUES(plan_data),
             created_at = CURRENT_TIMESTAMP`,
            [userId, target_calories, preference, stringifiedPlan]
        );
        res.status(200).send("Meal plan saved successfully!");
    } catch (err) {
        console.error("Save plan error:", err);
        res.status(500).send("Database error saving plan: " + err.message);
    }
});

// ==========================================
// 🚀 HTML PAGE ROUTES
// ==========================================
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'index.html'));
});

// ==========================================
// 🚀 SERVER START
// ==========================================
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
    console.log(`🚀 Server running on http://localhost:${PORT}`);
    console.log(`📂 Open: http://localhost:${PORT}`);
});

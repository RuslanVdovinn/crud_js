const express = require('express');
const cors = require('cors');
const sqlite3 = require('sqlite3').verbose()
require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());

app.use(express.json());

class Database {
    constructor() {
        this.db = new sqlite3.Database('./database.sqlite');
        this.init();
    }

    async init() {
        await this.run(`
            CREATE TABLE IF NOT EXISTS users
            (
                id
                INTEGER
                PRIMARY
                KEY
                AUTOINCREMENT,
                name
                TEXT
                NOT
                NULL,
                email
                TEXT
                UNIQUE
                NOT
                NULL,
                age
                INTEGER,
                created_at
                DATETIME
                DEFAULT
                CURRENT_TIMESTAMP,
                updated_at
                DATETIME
                DEFAULT
                CURRENT_TIMESTAMP
            )
        `);

        await this.run(`
            CREATE TRIGGER IF NOT EXISTS update_user_timestamp 
            AFTER UPDATE ON users
            BEGIN
                UPDATE users SET updated_at = CURRENT_TIMESTAMP WHERE id = NEW.id;
            END
        `);
    }

    run(sql, params = []) {
        return new Promise((resolve, reject) => {
            this.db.run(sql, params, function (err) {
                if (err) reject(err);
                else resolve(this);
            });
        })
    }

    get(sql, params = []) {
        return new Promise((resolve, reject) => {
            this.db.get(sql, params, function (err, row) {
                if (err) reject(err);
                else resolve(row);
            });
        })
    }

    all(sql, params = []) {
        return new Promise((resolve, reject) => {
            this.db.all(sql, params, function (err, rows) {
                if (err) reject(err);
                else resolve(rows);
            });
        })
    }
}

const db = new Database();

function isValidEmail(email) {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return emailRegex.test(email);
}

app.get('/users', async (req, res) => {
    try {
        const users = await db.all('SELECT * FROM users');
        console.log(users);
        res.json(users);
    } catch (err) {
        console.log(err);
        return res.status(500).json({error: 'Database error'});
    }
})

app.get('/users/:id', async (req, res) => {
    try {
        const user = await db.get('SELECT * FROM users WHERE id = ?', [req.params.id]);
        console.log(user);
        if (!user) {
            return res.status(404).json({ error: 'User not found' });
        }
        res.json(user);
    } catch (err) {
        console.error(err);
        return res.status(500).json({error: 'Database error'});
    }
})

app.post('/users', async (req, res) => {
    try {
        const { name, email, age } = req.body;

        if (!name || !email) {
            return res.status(400).json({ error: 'Name and email are required' });
        }

        if (!isValidEmail(email)) {
            return res.status(400).json({ error: 'Invalid email format' });
        }

        const result = await db.run(
            'INSERT INTO users (name, email, age) VALUES (?, ?, ?)',
            [name, email, age]
        );

        const newUser = await db.get('SELECT * FROM users WHERE id = ?', [result.lastID]);
        res.status(201).json(newUser);
    } catch (error) {
        console.error(error);
        if (error.message.includes('UNIQUE constraint failed')) {
            res.status(400).json({ error: 'Email already exists' });
        } else {
            res.status(500).json({ error: 'Database error' });
        }
    }
});

app.put('/users/:id', async (req, res) => {
    try {
        const { name, email, age } = req.body;
        const userId = req.params.id;

        if (email && !isValidEmail(email)) {
            return res.status(400).json({ error: 'Invalid email format' });
        }

        const result = await db.run(
            'UPDATE users SET name = COALESCE(?, name), email = COALESCE(?, email), age = ? WHERE id = ?',
            [name, email, age, userId]
        );

        if (result.changes === 0) {
            return res.status(404).json({ error: 'User not found' });
        }

        const updatedUser = await db.get('SELECT * FROM users WHERE id = ?', [userId]);
        res.json(updatedUser);
    } catch (error) {
        res.status(500).json({ error: 'Database error' });
    }
});

app.delete('/users/:id', async (req, res) => {
    try {
        const result = await db.run('DELETE FROM users WHERE id = ?', [req.params.id]);

        if (result.changes === 0) {
            return res.status(404).json({ error: 'User not found' });
        }

        res.status(204).send();
    } catch (error) {
        res.status(500).json({ error: 'Database error' });
    }
});

app.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
});
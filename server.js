// Import required modules
const express = require('express');
const mysql = require('mysql2');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const cors = require('cors');
const multer = require('multer');
const path = require('path');
const dotenv = require('dotenv');
const fs = require('fs');

// Load environment variables
dotenv.config();

// Initialize express app
const app = express();

// Middleware
// More permissive CORS for development

// More flexible CORS configuration
const corsOptions = {
    origin: function (origin, callback) {
        // Allow requests with no origin (like mobile apps or curl)
        if (!origin) return callback(null, true);
        
        // Allowed origins
        const allowedOrigins = [
            'http://localhost:3000',
            'http://127.0.0.1:3000',
            'http://localhost:5500',
            'http://127.0.0.1:5500',
            'http://localhost:5501',
            'http://127.0.0.1:5501'
        ];
        
        if (allowedOrigins.indexOf(origin) !== -1 || process.env.NODE_ENV === 'development') {
            callback(null, true);
        } else {
            callback(new Error('Not allowed by CORS'));
        }
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With']
};

app.use(cors(corsOptions));

// Handle preflight requests
app.options('*', cors(corsOptions));

// Add this middleware to set headers for all responses
app.use((req, res, next) => {
    res.header('Access-Control-Allow-Origin', req.headers.origin);
    res.header('Access-Control-Allow-Credentials', 'true');
    res.header('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
    res.header('Access-Control-Allow-Headers', 'Origin, X-Requested-With, Content-Type, Accept, Authorization');
    next();
});

// Handle preflight requests explicitly
app.options('*', cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static('public'));

// Create uploads directory if it doesn't exist
if (!fs.existsSync('uploads')) {
    fs.mkdirSync('uploads');
}

// MySQL connection pool
const pool = mysql.createPool({
    host: process.env.DB_HOST || 'localhost',
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'ucu_innovators_hub',
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0
}).promise();

// Test database connection
async function testDBConnection() {
    try {
        const connection = await pool.getConnection();
        console.log('✅ Database connected successfully');
        console.log('📊 Connected to database:', process.env.DB_NAME);
        connection.release();
    } catch (err) {
        console.error('❌ Database connection failed!');
        console.error('Error details:', err.message);
    }
}
testDBConnection();

// JWT secret
const JWT_SECRET = process.env.JWT_SECRET || 'your-secret-key-change-this';

// ==================== MIDDLEWARE FUNCTIONS ====================

// Middleware to verify token and attach user
const authenticate = (req, res, next) => {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
        return res.status(401).json({ error: 'No token provided' });
    }

    const token = authHeader.split(' ')[1];
    
    try {
        const decoded = jwt.verify(token, JWT_SECRET);
        req.user = decoded;
        next();
    } catch (err) {
        console.error('Token verification error:', err);
        return res.status(403).json({ error: 'Invalid or expired token' });
    }
};

// Role-based authorization middleware
const authorize = (...roles) => {
    return (req, res, next) => {
        if (!req.user) {
            return res.status(401).json({ error: 'Authentication required' });
        }
        
        if (!roles.includes(req.user.role)) {
            return res.status(403).json({ 
                error: `Forbidden. Required roles: ${roles.join(', ')}` 
            });
        }
        next();
    };
};

// File upload setup
const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        cb(null, 'uploads/');
    },
    filename: (req, file, cb) => {
        const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
        cb(null, uniqueSuffix + path.extname(file.originalname));
    }
});

const upload = multer({ 
    storage: storage,
    limits: { fileSize: 10 * 1024 * 1024 }, // 10MB limit
    fileFilter: (req, file, cb) => {
        if (file.mimetype === 'application/pdf') {
            cb(null, true);
        } else {
            cb(new Error('Only PDF files are allowed'), false);
        }
    }
});

// ==================== AUTH ROUTES ====================

// Registration endpoint
app.post('/api/register', async (req, res) => {
    console.log('📝 Registration request received:', req.body);
    
    const { email, password, full_name, identifier, faculty, department } = req.body;
    
    // Validate required fields
    if (!email || !password || !full_name || !identifier) {
        return res.status(400).json({ error: 'All required fields must be filled' });
    }
    
    try {
        // Determine role: if ID starts with 'A' (case-insensitive) => admin, else student
        const role = identifier.toUpperCase().startsWith('A') ? 'admin' : 'student';
        
        // Hash password
        const hashedPassword = await bcrypt.hash(password, 10);
        
        // Insert into database
        const [result] = await pool.execute(
            'INSERT INTO users (email, password_hash, full_name, identifier, role, faculty, department) VALUES (?, ?, ?, ?, ?, ?, ?)',
            [email, hashedPassword, full_name, identifier, role, faculty || null, department || null]
        );
        
        console.log('✅ User created with ID:', result.insertId);
        
        res.status(201).json({ 
            message: 'User created successfully', 
            userId: result.insertId, 
            role 
        });
        
    } catch (err) {
        console.error('❌ Registration error:', err);
        
        if (err.code === 'ER_DUP_ENTRY') {
            return res.status(400).json({ error: 'Email or identifier already exists' });
        }
        
        res.status(500).json({ error: 'Database error: ' + err.message });
    }
});

// Login endpoint
app.post('/api/login', async (req, res) => {
    console.log('🔐 Login request received:', req.body.email);
    
    const { email, password } = req.body;
    
    if (!email || !password) {
        return res.status(400).json({ error: 'Email and password are required' });
    }
    
    try {
        const [rows] = await pool.execute('SELECT * FROM users WHERE email = ?', [email]);
        
        if (rows.length === 0) {
            return res.status(401).json({ error: 'Invalid email or password' });
        }

        const user = rows[0];
        const validPassword = await bcrypt.compare(password, user.password_hash);
        
        if (!validPassword) {
            return res.status(401).json({ error: 'Invalid email or password' });
        }

        const token = jwt.sign(
            { 
                id: user.id, 
                email: user.email, 
                role: user.role,
                full_name: user.full_name 
            },
            JWT_SECRET,
            { expiresIn: '7d' }
        );

        console.log('✅ Login successful for:', user.email);
        
        res.json({ 
            token, 
            user: { 
                id: user.id, 
                full_name: user.full_name, 
                email: user.email, 
                role: user.role 
            } 
        });
        
    } catch (err) {
        console.error('❌ Login error:', err);
        res.status(500).json({ error: 'Server error: ' + err.message });
    }
});

// ==================== CATEGORIES ROUTES ====================
// Get projects by student ID
app.get('/api/projects/student/:studentId', authenticate, async (req, res) => {
    try {
        // Check if user is requesting their own projects or is admin
        if (req.user.role !== 'admin' && req.user.id != req.params.studentId) {
            return res.status(403).json({ error: 'Unauthorized' });
        }
        
        const [rows] = await pool.execute(
            `SELECT p.*, c.name as category_name 
             FROM projects p 
             LEFT JOIN categories c ON p.category_id = c.id 
             WHERE p.student_id = ? 
             ORDER BY p.created_at DESC`,
            [req.params.studentId]
        );
        res.json(rows);
    } catch (err) {
        console.error('Error fetching student projects:', err);
        res.status(500).json({ error: err.message });
    }
});

// Delete project
app.delete('/api/projects/:id', authenticate, async (req, res) => {
    try {
        const [project] = await pool.execute('SELECT * FROM projects WHERE id = ?', [req.params.id]);
        
        if (project.length === 0) {
            return res.status(404).json({ error: 'Project not found' });
        }
        
        // Check if user owns the project or is admin
        if (req.user.role !== 'admin' && project[0].student_id !== req.user.id) {
            return res.status(403).json({ error: 'Unauthorized' });
        }
        
        await pool.execute('DELETE FROM projects WHERE id = ?', [req.params.id]);
        res.json({ message: 'Project deleted successfully' });
        
    } catch (err) {
        console.error('Error deleting project:', err);
        res.status(500).json({ error: err.message });
    }
});
// Get all categories
app.get('/api/categories', async (req, res) => {
    try {
        const [rows] = await pool.execute('SELECT * FROM categories ORDER BY name');
        res.json(rows);
    } catch (err) {
        console.error('❌ Error fetching categories:', err);
        res.status(500).json({ error: err.message });
    }
});

// ==================== PROJECTS ROUTES ====================

// Get all approved projects (public)
app.get('/api/projects', async (req, res) => {
    try {
        let sql = `
            SELECT p.*, c.name as category_name, u.full_name as student_name 
            FROM projects p 
            LEFT JOIN categories c ON p.category_id = c.id 
            LEFT JOIN users u ON p.student_id = u.id
            WHERE p.status = 'approved'
        `;
        const filters = [];
        const values = [];

        if (req.query.faculty) {
            filters.push('p.faculty = ?');
            values.push(req.query.faculty);
        }
        if (req.query.category_id) {
            filters.push('p.category_id = ?');
            values.push(req.query.category_id);
        }
        if (req.query.search) {
            filters.push('(p.title LIKE ? OR p.description LIKE ? OR p.technologies LIKE ?)');
            const searchPattern = `%${req.query.search}%`;
            values.push(searchPattern, searchPattern, searchPattern);
        }

        if (filters.length) {
            sql += ' AND ' + filters.join(' AND ');
        }
        sql += ' ORDER BY p.created_at DESC';

        const [rows] = await pool.execute(sql, values);
        res.json(rows);
    } catch (err) {
        console.error('❌ Error fetching projects:', err);
        res.status(500).json({ error: err.message });
    }
});

// Get a single project by ID
app.get('/api/projects/:id', async (req, res) => {
    try {
        const [rows] = await pool.execute(
            `SELECT p.*, c.name as category_name, u.full_name as student_name 
             FROM projects p 
             LEFT JOIN categories c ON p.category_id = c.id 
             LEFT JOIN users u ON p.student_id = u.id
             WHERE p.id = ?`,
            [req.params.id]
        );
        
        if (rows.length === 0) {
            return res.status(404).json({ error: 'Project not found' });
        }
        
        // Increment views
        await pool.execute('UPDATE projects SET views = views + 1 WHERE id = ?', [req.params.id]);
        
        res.json(rows[0]);
    } catch (err) {
        console.error('❌ Error fetching project:', err);
        res.status(500).json({ error: err.message });
    }
});

// Get projects by student ID
app.get('/api/projects/student/:studentId', authenticate, async (req, res) => {
    try {
        console.log('Fetching projects for student:', req.params.studentId);
        console.log('Requesting user:', req.user);
        
        // Check if user is requesting their own projects or is admin
        if (req.user.role !== 'admin' && req.user.id != req.params.studentId) {
            return res.status(403).json({ error: 'Unauthorized' });
        }
        
        const [rows] = await pool.execute(
            `SELECT p.*, c.name as category_name 
             FROM projects p 
             LEFT JOIN categories c ON p.category_id = c.id 
             WHERE p.student_id = ? 
             ORDER BY p.created_at DESC`,
            [req.params.studentId]
        );
        console.log(`Found ${rows.length} projects for student`);
        res.json(rows);
    } catch (err) {
        console.error('Error fetching student projects:', err);
        res.status(500).json({ error: err.message });
    }
});

// Submit a project (student only)
app.post('/api/projects', authenticate, authorize('student'), upload.single('document'), async (req, res) => {
    console.log('📝 Project submission received');
    console.log('User:', req.user);
    console.log('Body:', req.body);
    console.log('File:', req.file);
    
    const { title, description, category_id, technologies, github_link, faculty, department, year } = req.body;
    const document_path = req.file ? req.file.path : null;
    
    // Validate required fields
    if (!title || !description || !category_id) {
        return res.status(400).json({ error: 'Title, description, and category are required' });
    }
    
    try {
        const [result] = await pool.execute(
            `INSERT INTO projects 
             (title, description, category_id, technologies, github_link, document_path, student_id, faculty, department, year, status)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending')`,
            [title, description, category_id, technologies || null, github_link || null, document_path, req.user.id, faculty || null, department || null, year || null]
        );
        
        console.log('✅ Project created with ID:', result.insertId);
        
        res.status(201).json({ 
            message: 'Project submitted successfully', 
            projectId: result.insertId 
        });
    } catch (err) {
        console.error('❌ Error creating project:', err);
        res.status(500).json({ error: err.message });
    }
});

// Update project
app.put('/api/projects/:id', authenticate, async (req, res) => {
    const projectId = req.params.id;
    const { title, description, category_id, technologies, github_link, faculty, department, year } = req.body;

    try {
        const [project] = await pool.execute('SELECT * FROM projects WHERE id = ?', [projectId]);
        if (project.length === 0) {
            return res.status(404).json({ error: 'Project not found' });
        }

        // Check permissions
        if (req.user.role === 'student' && project[0].student_id !== req.user.id) {
            return res.status(403).json({ error: 'You can only edit your own projects' });
        }

        await pool.execute(
            `UPDATE projects SET title=?, description=?, category_id=?, technologies=?, github_link=?, faculty=?, department=?, year=? WHERE id=?`,
            [title, description, category_id, technologies, github_link, faculty, department, year, projectId]
        );
        
        res.json({ message: 'Project updated successfully' });
    } catch (err) {
        console.error('Error updating project:', err);
        res.status(500).json({ error: err.message });
    }
});

// Delete project
app.delete('/api/projects/:id', authenticate, async (req, res) => {
    try {
        const [project] = await pool.execute('SELECT * FROM projects WHERE id = ?', [req.params.id]);
        
        if (project.length === 0) {
            return res.status(404).json({ error: 'Project not found' });
        }
        
        // Check if user owns the project or is admin
        if (req.user.role !== 'admin' && project[0].student_id !== req.user.id) {
            return res.status(403).json({ error: 'Unauthorized' });
        }
        
        await pool.execute('DELETE FROM projects WHERE id = ?', [req.params.id]);
        res.json({ message: 'Project deleted successfully' });
        
    } catch (err) {
        console.error('Error deleting project:', err);
        res.status(500).json({ error: err.message });
    }
});

// Approve/reject project
app.post('/api/projects/:id/review', authenticate, authorize('admin', 'supervisor'), async (req, res) => {
    const { action, comment } = req.body; // action = 'approved' or 'rejected'
    
    if (!['approved', 'rejected'].includes(action)) {
        return res.status(400).json({ error: 'Invalid action' });
    }

    try {
        await pool.execute('UPDATE projects SET status = ? WHERE id = ?', [action, req.params.id]);
        
        // Log approval/rejection
        await pool.execute(
            'INSERT INTO approvals (project_id, supervisor_id, action, comment) VALUES (?, ?, ?, ?)',
            [req.params.id, req.user.id, action, comment || null]
        );
        
        res.json({ message: `Project ${action} successfully` });
    } catch (err) {
        console.error('Error reviewing project:', err);
        res.status(500).json({ error: err.message });
    }
});

// ==================== COMMENTS ROUTES ====================

// Get comments for a project
app.get('/api/projects/:id/comments', async (req, res) => {
    try {
        const [rows] = await pool.execute(
            `SELECT c.*, u.full_name as user_name 
             FROM comments c 
             JOIN users u ON c.user_id = u.id 
             WHERE c.project_id = ? 
             ORDER BY c.created_at DESC`,
            [req.params.id]
        );
        res.json(rows);
    } catch (err) {
        console.error('Error fetching comments:', err);
        res.status(500).json({ error: err.message });
    }
});

// Add comment
app.post('/api/projects/:id/comments', authenticate, async (req, res) => {
    const { content } = req.body;
    if (!content) {
        return res.status(400).json({ error: 'Content required' });
    }

    try {
        await pool.execute(
            'INSERT INTO comments (project_id, user_id, content) VALUES (?, ?, ?)',
            [req.params.id, req.user.id, content]
        );
        res.status(201).json({ message: 'Comment added successfully' });
    } catch (err) {
        console.error('Error adding comment:', err);
        res.status(500).json({ error: err.message });
    }
});

// ==================== ADMIN ROUTES ====================

// Get admin stats
app.get('/api/admin/stats', authenticate, authorize('admin'), async (req, res) => {
    try {
        const [[{ totalProjects }]] = await pool.execute('SELECT COUNT(*) as totalProjects FROM projects');
        const [[{ pendingApprovals }]] = await pool.execute('SELECT COUNT(*) as pendingApprovals FROM projects WHERE status = "pending"');
        const [[{ totalStudents }]] = await pool.execute('SELECT COUNT(*) as totalStudents FROM users WHERE role = "student"');
        
        // Projects per faculty
        const [facultyStats] = await pool.execute('SELECT faculty, COUNT(*) as count FROM projects GROUP BY faculty');
        
        // Trending technologies
        const [techRows] = await pool.execute('SELECT technologies FROM projects');
        const techCount = {};
        techRows.forEach(row => {
            if (row.technologies) {
                row.technologies.split(',').forEach(tech => {
                    const t = tech.trim();
                    if (t) techCount[t] = (techCount[t] || 0) + 1;
                });
            }
        });
        
        const trendingTech = Object.entries(techCount)
            .map(([name, count]) => ({ name, count }))
            .sort((a, b) => b.count - a.count)
            .slice(0, 5);

        res.json({
            totalProjects,
            pendingApprovals,
            totalStudents,
            facultyStats: facultyStats || [],
            trendingTech
        });
    } catch (err) {
        console.error('Stats error:', err);
        res.status(500).json({ error: err.message });
    }
});

// Get pending projects
app.get('/api/admin/pending-projects', authenticate, authorize('admin', 'supervisor'), async (req, res) => {
    try {
        const [rows] = await pool.execute(
            `SELECT p.*, u.full_name as student_name 
             FROM projects p 
             JOIN users u ON p.student_id = u.id 
             WHERE p.status = 'pending' 
             ORDER BY p.created_at DESC`
        );
        res.json(rows);
    } catch (err) {
        console.error('Pending projects error:', err);
        res.status(500).json({ error: err.message });
    }
});

// ==================== SERVE UPLOADED FILES ====================
app.use('/uploads', express.static('uploads'));

// ==================== ERROR HANDLING MIDDLEWARE ====================
app.use((err, req, res, next) => {
    console.error('Server error:', err);
    res.status(500).json({ error: err.message });
});

// ==================== SERVER START ====================
const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
    console.log(`
    🚀 Server is running!
    📡 Port: ${PORT}
    🔗 URL: http://localhost:${PORT}
    📁 Serving static files from: /public
    📁 Uploads directory: /uploads
    `);
});
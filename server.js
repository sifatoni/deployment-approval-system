const express = require('express');
const multer = require('multer');
const bcrypt = require('bcrypt');
const session = require('express-session');
const fs = require('fs');
const path = require('path');

const app = express();
const PORT = 3000;

// Middleware
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static('public'));
app.use('/uploads', express.static('uploads'));

// Session setup
app.use(session({
    secret: 'sokrio-secret-key-2025',
    resave: false,
    saveUninitialized: false,
    cookie: { secure: false }
}));

// File upload configuration
const storage = multer.diskStorage({
    destination: function (req, file, cb) {
        let uploadPath = 'uploads/';
        
        if (file.fieldname === 'srs' || file.fieldname === 'srsFiles') {
            uploadPath += 'srs/';
        } else if (file.fieldname === 'apk') {
            uploadPath += 'apk/';
        } else if (file.fieldname === 'docs') {
            uploadPath += 'docs/';
        }
        
        if (!fs.existsSync(uploadPath)) {
            fs.mkdirSync(uploadPath, { recursive: true });
        }
        cb(null, uploadPath);
    },
    filename: function (req, file, cb) {
        const timestamp = Date.now();
        cb(null, timestamp + '-' + file.originalname);
    }
});

const upload = multer({ 
    storage: storage,
    limits: { fileSize: 100 * 1024 * 1024 }
});

// Helper functions
function readJSON(filename) {
    const filepath = path.join(__dirname, 'data', filename);
    if (!fs.existsSync(filepath)) {
        return filename === 'users.json' ? { users: [] } : 
               filename === 'modules.json' ? { modules: [] } : 
               { history: [] };
    }
    return JSON.parse(fs.readFileSync(filepath, 'utf8'));
}

function writeJSON(filename, data) {
    const filepath = path.join(__dirname, 'data', filename);
    const dirpath = path.dirname(filepath);
    
    if (!fs.existsSync(dirpath)) {
        fs.mkdirSync(dirpath, { recursive: true });
    }
    
    fs.writeFileSync(filepath, JSON.stringify(data, null, 2));
}

function initializeAdmin() {
    const usersData = readJSON('users.json');
    const adminExists = usersData.users.find(u => u.userId === 'Admin');
    
    if (!adminExists) {
        const hashedPassword = bcrypt.hashSync('Sokrio@2020', 10);
        usersData.users.push({
            userId: 'Admin',
            password: hashedPassword,
            name: 'Master Admin',
            designation: 'Administrator',
            role: ['master'],
            permissions: ['all']
        });
        writeJSON('users.json', usersData);
        console.log('✓ Master Admin account created');
    }
}

initializeAdmin();

function isAuthenticated(req, res, next) {
    if (req.session.userId) {
        next();
    } else {
        res.status(401).json({ error: 'Unauthorized' });
    }
}

function isMasterAdmin(req, res, next) {
    const usersData = readJSON('users.json');
    const user = usersData.users.find(u => u.userId === req.session.userId);
    
    if (user) {
        const roles = Array.isArray(user.role) ? user.role : [user.role];
        if (roles.includes('master')) {
            return next();
        }
    }
    
    res.status(403).json({ error: 'Forbidden: Master admin only' });
}

function logHistory(action, userId, data) {
    const historyData = readJSON('history.json');
    
    historyData.history.push({
        action,
        userId,
        data,
        timestamp: new Date().toISOString()
    });
    
    writeJSON('history.json', historyData);
}

// Routes
app.get('/', (req, res) => {
    res.redirect('/login.html');
});

app.post('/api/login', (req, res) => {
    const { userId, password } = req.body;
    const usersData = readJSON('users.json');
    const user = usersData.users.find(u => u.userId === userId);
    
    if (user && bcrypt.compareSync(password, user.password)) {
        req.session.userId = user.userId;
        req.session.role = user.role;
        res.json({ 
            success: true, 
            user: {
                userId: user.userId,
                name: user.name,
                designation: user.designation,
                role: user.role,
                permissions: user.permissions
            }
        });
    } else {
        res.status(401).json({ error: 'Invalid credentials' });
    }
});

app.post('/api/logout', (req, res) => {
    req.session.destroy();
    res.json({ success: true });
});

app.get('/api/current-user', isAuthenticated, (req, res) => {
    const usersData = readJSON('users.json');
    const user = usersData.users.find(u => u.userId === req.session.userId);
    
    if (user) {
        res.json({
            userId: user.userId,
            name: user.name,
            designation: user.designation,
            role: user.role,
            permissions: user.permissions
        });
    } else {
        res.status(404).json({ error: 'User not found' });
    }
});

app.post('/api/users', isAuthenticated, isMasterAdmin, (req, res) => {
    const { userId, password, name, designation, role, permissions } = req.body;
    const usersData = readJSON('users.json');
    
    const userExists = usersData.users.find(u => u.userId === userId);
    if (userExists) {
        return res.status(400).json({ error: 'User ID already exists' });
    }
    
    const hashedPassword = bcrypt.hashSync(password, 10);
    const userRoles = Array.isArray(role) ? role : [role];
    
    usersData.users.push({
        userId,
        password: hashedPassword,
        name,
        designation,
        role: userRoles,
        permissions: permissions || []
    });
    
    writeJSON('users.json', usersData);
    logHistory('USER_CREATED', req.session.userId, { userId, name, designation, role: userRoles });
    
    res.json({ success: true, message: 'User created successfully' });
});

app.put('/api/users/:userId', isAuthenticated, isMasterAdmin, (req, res) => {
    const { userId } = req.params;
    const { password, name, designation, role, permissions } = req.body;
    const usersData = readJSON('users.json');
    
    const userIndex = usersData.users.findIndex(u => u.userId === userId);
    if (userIndex === -1) {
        return res.status(404).json({ error: 'User not found' });
    }
    
    if (password) {
        usersData.users[userIndex].password = bcrypt.hashSync(password, 10);
    }
    if (name) usersData.users[userIndex].name = name;
    if (designation) usersData.users[userIndex].designation = designation;
    if (role) {
        usersData.users[userIndex].role = Array.isArray(role) ? role : [role];
    }
    if (permissions) usersData.users[userIndex].permissions = permissions;
    
    writeJSON('users.json', usersData);
    logHistory('USER_UPDATED', req.session.userId, { userId, updates: req.body });
    
    res.json({ success: true, message: 'User updated successfully' });
});

app.delete('/api/users/:userId', isAuthenticated, isMasterAdmin, (req, res) => {
    const { userId } = req.params;
    const usersData = readJSON('users.json');
    
    if (userId === 'Admin') {
        return res.status(400).json({ error: 'Cannot delete master admin' });
    }
    
    usersData.users = usersData.users.filter(u => u.userId !== userId);
    writeJSON('users.json', usersData);
    logHistory('USER_DELETED', req.session.userId, { userId });
    
    res.json({ success: true, message: 'User deleted successfully' });
});

app.get('/api/users', isAuthenticated, isMasterAdmin, (req, res) => {
    const usersData = readJSON('users.json');
    const users = usersData.users.map(u => ({
        userId: u.userId,
        name: u.name,
        designation: u.designation,
        role: u.role,
        permissions: u.permissions
    }));
    res.json(users);
});

app.get('/api/approvers', isAuthenticated, (req, res) => {
    const usersData = readJSON('users.json');
    
    const approvers = usersData.users.filter(user => {
        const roles = Array.isArray(user.role) ? user.role : [user.role];
        return roles.includes('approver') || roles.includes('master');
    }).map(u => ({
        userId: u.userId,
        name: u.name,
        designation: u.designation,
        role: u.role
    }));
    
    res.json(approvers);
});

app.post('/api/modules', isAuthenticated, (req, res) => {
    const { moduleName, viewerLink, prototypeLink, devLink, deadline, approvers } = req.body;
    const modulesData = readJSON('modules.json');
    
    const newModule = {
        id: Date.now().toString(),
        moduleName,
        viewerLink,
        prototypeLink,
        devLink,
        srsFiles: [],
        apkVersions: [],
        webVersions: [],
        deadline,
        approvers: approvers || [],
        approvals: [],
        status: 'Not Ready For Deploy',
        createdBy: req.session.userId,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
    };
    
    modulesData.modules.push(newModule);
    writeJSON('modules.json', modulesData);
    logHistory('MODULE_CREATED', req.session.userId, { moduleId: newModule.id, moduleName });
    
    res.json({ success: true, module: newModule });
});

app.post('/api/modules/create-with-files', isAuthenticated, upload.array('srsFiles', 10), (req, res) => {
    const { moduleName, viewerLink, prototypeLink, devLink, deadline } = req.body;
    
    let approvers = [];
    try {
        approvers = JSON.parse(req.body.approvers);
    } catch (e) {
        approvers = [];
    }
    
    const modulesData = readJSON('modules.json');
    
    const srsFiles = req.files ? req.files.map(file => ({
        filename: file.filename,
        originalname: file.originalname,
        path: file.path,
        uploadedBy: req.session.userId,
        uploadedAt: new Date().toISOString()
    })) : [];
    
    const newModule = {
        id: Date.now().toString(),
        moduleName,
        viewerLink,
        prototypeLink,
        devLink,
        srsFiles: srsFiles,
        apkVersions: [],
        webVersions: [],
        deadline,
        approvers: approvers,
        approvals: [],
        status: 'Not Ready For Deploy',
        createdBy: req.session.userId,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
    };
    
    modulesData.modules.push(newModule);
    writeJSON('modules.json', modulesData);
    logHistory('MODULE_CREATED', req.session.userId, { moduleId: newModule.id, moduleName, srsFilesCount: srsFiles.length });
    
    res.json({ success: true, module: newModule });
});

app.post('/api/modules/:id/srs', isAuthenticated, upload.single('srs'), (req, res) => {
    const { id } = req.params;
    const modulesData = readJSON('modules.json');
    
    const moduleIndex = modulesData.modules.findIndex(m => m.id === id);
    if (moduleIndex === -1) {
        return res.status(404).json({ error: 'Module not found' });
    }
    
    const srsFile = {
        filename: req.file.filename,
        originalname: req.file.originalname,
        path: req.file.path,
        uploadedBy: req.session.userId,
        uploadedAt: new Date().toISOString()
    };
    
    modulesData.modules[moduleIndex].srsFiles.push(srsFile);
    modulesData.modules[moduleIndex].updatedAt = new Date().toISOString();
    writeJSON('modules.json', modulesData);
    logHistory('SRS_UPLOADED', req.session.userId, { moduleId: id, filename: req.file.originalname });
    
    res.json({ success: true, file: srsFile });
});

app.post('/api/modules/:id/apk', isAuthenticated, upload.single('apk'), (req, res) => {
    const { id } = req.params;
    const modulesData = readJSON('modules.json');
    
    const moduleIndex = modulesData.modules.findIndex(m => m.id === id);
    if (moduleIndex === -1) {
        return res.status(404).json({ error: 'Module not found' });
    }
    
    const apkFile = {
        version: modulesData.modules[moduleIndex].apkVersions.length + 1,
        filename: req.file.filename,
        originalname: req.file.originalname,
        path: req.file.path,
        uploadedBy: req.session.userId,
        uploadedAt: new Date().toISOString()
    };
    
    modulesData.modules[moduleIndex].apkVersions.unshift(apkFile);
    
    if (modulesData.modules[moduleIndex].apkVersions.length > 3) {
        const removed = modulesData.modules[moduleIndex].apkVersions.splice(3);
        removed.forEach(file => {
            if (fs.existsSync(file.path)) {
                fs.unlinkSync(file.path);
            }
        });
    }
    
    modulesData.modules[moduleIndex].updatedAt = new Date().toISOString();
    writeJSON('modules.json', modulesData);
    logHistory('APK_UPLOADED', req.session.userId, { moduleId: id, filename: req.file.originalname, version: apkFile.version });
    
    res.json({ success: true, file: apkFile });
});

app.post('/api/modules/:id/web', isAuthenticated, (req, res) => {
    const { id } = req.params;
    const { webLink } = req.body;
    const modulesData = readJSON('modules.json');
    
    const moduleIndex = modulesData.modules.findIndex(m => m.id === id);
    if (moduleIndex === -1) {
        return res.status(404).json({ error: 'Module not found' });
    }
    
    const webVersion = {
        version: modulesData.modules[moduleIndex].webVersions.length + 1,
        link: webLink,
        uploadedBy: req.session.userId,
        uploadedAt: new Date().toISOString()
    };
    
    modulesData.modules[moduleIndex].webVersions.unshift(webVersion);
    
    if (modulesData.modules[moduleIndex].webVersions.length > 3) {
        modulesData.modules[moduleIndex].webVersions.splice(3);
    }
    
    modulesData.modules[moduleIndex].updatedAt = new Date().toISOString();
    writeJSON('modules.json', modulesData);
    logHistory('WEB_LINK_ADDED', req.session.userId, { moduleId: id, webLink, version: webVersion.version });
    
    res.json({ success: true, version: webVersion });
});

app.put('/api/modules/:id/deadline', isAuthenticated, (req, res) => {
    const { id } = req.params;
    const { deadline } = req.body;
    const modulesData = readJSON('modules.json');
    
    const moduleIndex = modulesData.modules.findIndex(m => m.id === id);
    if (moduleIndex === -1) {
        return res.status(404).json({ error: 'Module not found' });
    }
    
    const oldDeadline = modulesData.modules[moduleIndex].deadline;
    modulesData.modules[moduleIndex].deadline = deadline;
    modulesData.modules[moduleIndex].updatedAt = new Date().toISOString();
    writeJSON('modules.json', modulesData);
    logHistory('DEADLINE_UPDATED', req.session.userId, { moduleId: id, oldDeadline, newDeadline: deadline });
    
    res.json({ success: true });
});

app.post('/api/modules/:id/approval', isAuthenticated, upload.any(), (req, res) => {
    const { id } = req.params;
    const { action, remarks } = req.body;
    const modulesData = readJSON('modules.json');
    
    const moduleIndex = modulesData.modules.findIndex(m => m.id === id);
    if (moduleIndex === -1) {
        return res.status(404).json({ error: 'Module not found' });
    }
    
    const module = modulesData.modules[moduleIndex];
    
    if (!module.approvers.includes(req.session.userId)) {
        return res.status(403).json({ error: 'You are not authorized to approve this module' });
    }
    
    const existingApproval = module.approvals.find(a => a.userId === req.session.userId);
    if (existingApproval) {
        return res.status(400).json({ error: 'You have already provided your approval' });
    }
    
    const approval = {
        userId: req.session.userId,
        action: action,
        remarks: remarks || '',
        attachments: req.files ? req.files.map(f => ({
            filename: f.filename,
            originalname: f.originalname,
            path: f.path
        })) : [],
        timestamp: new Date().toISOString()
    };
    
    modulesData.modules[moduleIndex].approvals.push(approval);
    
    const allApproved = module.approvers.every(approverId => {
        const approval = modulesData.modules[moduleIndex].approvals.find(a => a.userId === approverId);
        return approval && approval.action === 'approve';
    });
    
    const anyDenied = modulesData.modules[moduleIndex].approvals.some(a => a.action === 'deny');
    
    if (allApproved) {
        modulesData.modules[moduleIndex].status = 'Ready For Deployment';
    } else if (anyDenied) {
        modulesData.modules[moduleIndex].status = 'Denied';
    } else {
        modulesData.modules[moduleIndex].status = 'Pending Approval';
    }
    
    modulesData.modules[moduleIndex].updatedAt = new Date().toISOString();
    writeJSON('modules.json', modulesData);
    logHistory('APPROVAL_SUBMITTED', req.session.userId, { moduleId: id, action, remarks });
    
    res.json({ success: true, status: modulesData.modules[moduleIndex].status });
});

app.get('/api/modules', isAuthenticated, (req, res) => {
    const modulesData = readJSON('modules.json');
    res.json(modulesData.modules);
});

app.get('/api/modules/:id', isAuthenticated, (req, res) => {
    const { id } = req.params;
    const modulesData = readJSON('modules.json');
    
    const module = modulesData.modules.find(m => m.id === id);
    if (!module) {
        return res.status(404).json({ error: 'Module not found' });
    }
    
    res.json(module);
});

app.delete('/api/modules/:id', isAuthenticated, (req, res) => {
    const { id } = req.params;
    const modulesData = readJSON('modules.json');
    
    const moduleIndex = modulesData.modules.findIndex(m => m.id === id);
    if (moduleIndex === -1) {
        return res.status(404).json({ error: 'Module not found' });
    }
    
    const module = modulesData.modules[moduleIndex];
    const usersData = readJSON('users.json');
    const user = usersData.users.find(u => u.userId === req.session.userId);
    
    const userRoles = Array.isArray(user.role) ? user.role : [user.role];
    const isMaster = userRoles.includes('master');
    const isCreator = module.createdBy === req.session.userId;
    
    if (!isMaster && !isCreator) {
        return res.status(403).json({ error: 'Only master admin or module creator can delete' });
    }
    
    module.srsFiles.forEach(file => {
        if (fs.existsSync(file.path)) {
            fs.unlinkSync(file.path);
        }
    });
    
    module.apkVersions.forEach(file => {
        if (fs.existsSync(file.path)) {
            fs.unlinkSync(file.path);
        }
    });
    
    modulesData.modules.splice(moduleIndex, 1);
    writeJSON('modules.json', modulesData);
    
    logHistory('MODULE_DELETED', req.session.userId, { 
        moduleId: id, 
        moduleName: module.moduleName 
    });
    
    console.log(`Module deleted: ${module.moduleName} by ${req.session.userId}`);
    res.json({ success: true, message: 'Module deleted successfully' });
});

app.get('/api/history', isAuthenticated, (req, res) => {
    const historyData = readJSON('history.json');
    res.json(historyData.history);
});

app.get('/api/modules/:id/history', isAuthenticated, (req, res) => {
    const { id } = req.params;
    const historyData = readJSON('history.json');
    
    const moduleHistory = historyData.history.filter(h => h.data.moduleId === id);
    res.json(moduleHistory);
});

app.get('/api/download/:type/:filename', isAuthenticated, (req, res) => {
    const { type, filename } = req.params;
    const filepath = path.join(__dirname, 'uploads', type, filename);
    
    if (fs.existsSync(filepath)) {
        res.download(filepath);
    } else {
        res.status(404).json({ error: 'File not found' });
    }
});

app.listen(PORT, () => {
    console.log('\n' + '='.repeat(60));
    console.log('🚀  DEPLOYMENT APPROVAL SYSTEM');
    console.log('='.repeat(60));
    console.log(`✓ Server running at: http://localhost:${PORT}`);
    console.log(`✓ Login page: http://localhost:${PORT}/login.html`);
    console.log('='.repeat(60));
    console.log('📋 Default Admin Credentials:');
    console.log('   User ID: Admin');
    console.log('   Password: Sokrio@2020');
    console.log('='.repeat(60));
    console.log('\nPress Ctrl+C to stop the server\n');
});

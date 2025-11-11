const fs = require('fs');
const path = require('path');

console.log('🚀 Setting up Deployment Approval System...\n');

// Define folder structure
const folders = [
    'data',
    'uploads/srs',
    'uploads/apk',
    'uploads/docs',
    'public'
];

// Create folders
console.log('📁 Creating folders...');
folders.forEach(folder => {
    const folderPath = path.join(__dirname, folder);
    if (!fs.existsSync(folderPath)) {
        fs.mkdirSync(folderPath, { recursive: true });
        console.log(`   ✓ Created: ${folder}`);
    } else {
        console.log(`   → Already exists: ${folder}`);
    }
});

// Create empty JSON files with initial structure
console.log('\n📄 Creating data files...');

const dataFiles = {
    'data/users.json': { users: [] },
    'data/modules.json': { modules: [] },
    'data/history.json': { history: [] }
};

Object.entries(dataFiles).forEach(([file, content]) => {
    const filePath = path.join(__dirname, file);
    if (!fs.existsSync(filePath)) {
        fs.writeFileSync(filePath, JSON.stringify(content, null, 2));
        console.log(`   ✓ Created: ${file}`);
    } else {
        console.log(`   → Already exists: ${file}`);
    }
});

// Create .gitignore
console.log('\n🔒 Creating .gitignore...');
const gitignore = `node_modules/
uploads/
data/
.env
*.log
`;
fs.writeFileSync('.gitignore', gitignore);
console.log('   ✓ Created: .gitignore');

// Create empty HTML/CSS/JS files
console.log('\n📝 Creating frontend files...');

const publicFiles = [
    'public/index.html',
    'public/login.html',
    'public/admin.html',
    'public/module.html',
    'public/style.css',
    'public/script.js'
];

publicFiles.forEach(file => {
    const filePath = path.join(__dirname, file);
    if (!fs.existsSync(filePath)) {
        fs.writeFileSync(filePath, '');
        console.log(`   ✓ Created: ${file}`);
    } else {
        console.log(`   → Already exists: ${file}`);
    }
});

// Create server.js with basic structure
console.log('\n⚙️  Creating server.js...');
const serverTemplate = `const express = require('express');
const app = express();
const PORT = 3000;

app.get('/', (req, res) => {
    res.send('Deployment Approval System - Server Running!');
});

app.listen(PORT, () => {
    console.log(\`Server running on http://localhost:\${PORT}\`);
});
`;

if (!fs.existsSync('server.js')) {
    fs.writeFileSync('server.js', serverTemplate);
    console.log('   ✓ Created: server.js');
} else {
    console.log('   → Already exists: server.js');
}

console.log('\n✅ Setup completed successfully!');
console.log('\n📋 Next steps:');
console.log('   1. Run: npm init -y');
console.log('   2. Run: npm install express multer bcrypt express-session');
console.log('   3. Add your code to the created files');
console.log('   4. Run: node server.js');
console.log('\n');

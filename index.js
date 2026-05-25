const express = require('express');
const jwt = require('jsonwebtoken');
const bcryptjs = require('bcryptjs');

const app = express();
const PORT = 3000;
const JWT_SECRET = 'your-secret-key';

// Middleware
app.use(express.json());

// Hardcoded users
const users = [
  { id: 1, username: 'admin', password: bcryptjs.hashSync('password123', 10) }
];

// Public routes
app.get('/hello', (req, res) => {
  res.send('hi there');
});

app.get('/goodbye', (req, res) => {
  res.send('goodbye world');
});

// Login route
app.post('/login', (req, res) => {
  const { username, password } = req.body;
  const user = users.find(u => u.username === username);

  if (!user || !bcryptjs.compareSync(password, user.password)) {
    return res.status(401).json({ message: 'Invalid credentials' });
  }

  const token = jwt.sign({ id: user.id, username: user.username }, JWT_SECRET, { expiresIn: '1h' });
  res.json({ token });
});

// JWT auth middleware
function authMiddleware(req, res, next) {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    return res.status(401).json({ message: 'No token provided' });
  }
  try {
    const token = header.split(' ')[1];
    req.user = jwt.verify(token, JWT_SECRET);
    next();
  } catch {
    return res.status(401).json({ message: 'Invalid token' });
  }
}

// Protected route
app.get('/protected', authMiddleware, (req, res) => {
  res.json({ message: 'Welcome admin', user: req.user });
});

// Only start the server when run directly
if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
  });
}

module.exports = app;

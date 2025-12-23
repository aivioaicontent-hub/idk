

const express = require('express');
const cors = require('cors');
const bodyParser = require('body-parser');

const app = express();
const PORT = 8080;

// Middleware
app.use(cors());
app.use(bodyParser.json());

// Store active sessions and command queues
const sessions = new Map();
// Structure: { token: { commands: [], lastPoll: timestamp } }

// Web app sends commands here
app.post('/api/commands', (req, res) => {
    const { token, commands } = req.body;
    
    if (!token || !commands) {
        return res.status(400).json({ error: 'Missing token or commands' });
    }

    if (!sessions.has(token)) {
        sessions.set(token, { commands: [], lastPoll: Date.now() });
    }

    const session = sessions.get(token);
    session.commands.push(...commands);
    
    console.log(`[${token.substring(0, 8)}...] Queued ${commands.length} commands`);
    
    res.json({ success: true, queued: commands.length });
});

// Plugin polls for commands here
app.get('/api/poll', (req, res) => {
    const token = req.query.token;
    
    if (!token) {
        return res.status(400).json({ error: 'Missing token' });
    }

    if (!sessions.has(token)) {
        sessions.set(token, { commands: [], lastPoll: Date.now() });
    }

    const session = sessions.get(token);
    session.lastPoll = Date.now();
    
    // Return all pending commands
    const commands = [...session.commands];
    session.commands = []; // Clear the queue
    
    if (commands.length > 0) {
        console.log(`[${token.substring(0, 8)}...] Sent ${commands.length} commands to plugin`);
    }
    
    res.json({ commands });
});

// Plugin sends results back here (optional)
app.post('/api/result', (req, res) => {
    const { token, result } = req.body;
    
    console.log(`[${token.substring(0, 8)}...] Result:`, result);
    
    res.json({ success: true });
});

// Health check
app.get('/health', (req, res) => {
    res.json({ 
        status: 'ok', 
        activeSessions: sessions.size,
        uptime: process.uptime()
    });
});

// Clean up old sessions (inactive for 10 minutes)
setInterval(() => {
    const now = Date.now();
    const timeout = 10 * 60 * 1000; // 10 minutes
    
    for (const [token, session] of sessions.entries()) {
        if (now - session.lastPoll > timeout) {
            sessions.delete(token);
            console.log(`[${token.substring(0, 8)}...] Session expired`);
        }
    }
}, 60 * 1000); // Run every minute

// Start server
app.listen(PORT, () => {
    console.log(`
╔═══════════════════════════════════════╗
║     NOXX SERVER RUNNING               ║
║     Port: ${PORT}                        ║
║     http://localhost:${PORT}              ║
╚═══════════════════════════════════════╝
    `);
});

// Graceful shutdown
process.on('SIGINT', () => {
    console.log('\nShutting down NOXX server...');
    process.exit(0);
});

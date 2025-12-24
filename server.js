const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');

const app = express();
const server = http.createServer(app);
const io = new Server(server);

let onlineUsers = {}; 
let activeGroups = {}; 
let registeredUsers = {}; // { "Username": "Password" }
let messageStore = {};    // { "Username": [Array of missed messages] }

app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'index.html'));
});

io.on('connection', (socket) => {
    
    socket.on('login', (data) => {
        const { name, password } = data;

        // Register if new, or check password if exists
        if (!registeredUsers[name]) {
            registeredUsers[name] = password;
            messageStore[name] = [];
        } 

        if (registeredUsers[name] === password) {
            onlineUsers[socket.id] = { name, id: socket.id };
            
            // Send Missed Messages from the Store
            if (messageStore[name].length > 0) {
                socket.emit('missedMessages', messageStore[name]);
                messageStore[name] = []; // Clear store after delivery
            }

            io.emit('updateUserLists', {
                online: Object.values(onlineUsers),
                allUsers: Object.keys(registeredUsers)
            });
            socket.emit('loginResponse', { success: true, name });
        } else {
            socket.emit('loginResponse', { success: false, msg: "Wrong Password!" });
        }
    });

    socket.on('joinGroup', (data) => {
        const { room, password } = data;
        if (!activeGroups[room]) {
            activeGroups[room] = password;
            socket.join(room);
            socket.emit('groupStatus', { success: true, room: room, msg: "Group Created!" });
        } else if (activeGroups[room] === password) {
            socket.join(room);
            socket.emit('groupStatus', { success: true, room: room, msg: "Joined Group!" });
        } else {
            socket.emit('groupStatus', { success: false, msg: "Wrong Group Password!" });
        }
    });

    socket.on('chatMessage', (data) => {
        const payload = { user: onlineUsers[socket.id]?.name || "Unknown", text: data.text, target: data.target };
        if (data.room) {
            io.to(data.room).emit('receiveMessage', payload);
        } else {
            const targetSocket = Object.keys(onlineUsers).find(id => onlineUsers[id].name === data.target);
            if (targetSocket) io.to(targetSocket).emit('receiveMessage', payload);
            else if (registeredUsers[data.target]) messageStore[data.target].push(payload);
        }
    });

    socket.on('imageMessage', (data) => {
        const payload = { user: onlineUsers[socket.id]?.name || "Unknown", image: data.image, target: data.target };
        if (data.room) {
            io.to(data.room).emit('receiveImage', payload);
        } else {
            const targetSocket = Object.keys(onlineUsers).find(id => onlineUsers[id].name === data.target);
            if (targetSocket) io.to(targetSocket).emit('receiveImage', payload);
            else if (registeredUsers[data.target]) messageStore[data.target].push(payload);
        }
    });

    socket.on('disconnect', () => {
        delete onlineUsers[socket.id];
        io.emit('updateUserLists', {
            online: Object.values(onlineUsers),
            allUsers: Object.keys(registeredUsers)
        });
    });
});

server.listen(3000, () => {
    console.log('Denreisha LIVE at http://localhost:3000');
});
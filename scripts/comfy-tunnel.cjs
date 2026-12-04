const { Client } = require('ssh2');
const net = require('net');
const fs = require('fs');
const path = require('path');
const hostName = process.env.GAL_STUDIO_SSH_ALIAS || 'h100-2000';
const localHost = process.env.GAL_STUDIO_TUNNEL_HOST || '127.0.0.1';
const localPort = Number(process.env.GAL_STUDIO_TUNNEL_PORT || 8189);
const remoteHost = process.env.GAL_STUDIO_COMFY_REMOTE_HOST || '127.0.0.1';
const remotePort = Number(process.env.GAL_STUDIO_COMFY_REMOTE_PORT || 8189);
const configPath = process.env.DSH_SSH_CONFIG || path.join(process.env.USERPROFILE, '.dsh', 'dsh-ssh.json');
const config = JSON.parse(fs.readFileSync(configPath, 'utf8'));
// Resolve the SSH profile by alias only: host, port and credentials stay in the
// local DSH config file and are never duplicated in this repository.
const aliases = (config.hosts || []).map(h => h.alias).filter(Boolean);
const profile = (config.hosts || []).find(h => h.alias === hostName);
if (!profile) throw new Error('DSH SSH profile not found: ' + hostName + (aliases.length ? ' (available aliases: ' + aliases.join(', ') + ')' : '') + '. Set GAL_STUDIO_SSH_ALIAS or check ' + configPath);
if (profile.auth?.kind !== 'password' || !profile.auth.password) throw new Error('SSH profile ' + hostName + ' needs a password credential in the local DSH config');
let connection;
let stopping = false;
function connect() {
  connection = new Client();
  connection.on('ready', () => { console.log('SSH ready: ' + profile.host + ':' + profile.port + ' -> ' + remoteHost + ':' + remotePort); });
  connection.on('error', error => console.error('SSH error: ' + error.message));
  connection.on('close', () => { if (!stopping) { console.error('SSH closed; retrying in 3s'); setTimeout(connect, 3000); } });
  connection.connect({ host: profile.host, port: profile.port, username: profile.user, password: profile.auth.password, readyTimeout: 15000, keepaliveInterval: 10000, keepaliveCountMax: 3 });
}
const server = net.createServer(socket => {
  if (!connection || !connection._sock || connection._sock.destroyed) { socket.destroy(new Error('SSH is not connected')); return; }
  connection.forwardOut('127.0.0.1', 0, remoteHost, remotePort, (error, stream) => {
    if (error) { socket.destroy(error); return; }
    socket.pipe(stream).pipe(socket);
    socket.on('error', () => stream.destroy()); stream.on('error', () => socket.destroy());
  });
});
server.on('error', error => { console.error('Tunnel error: ' + error.message); process.exitCode = 1; });
server.listen(localPort, localHost, () => { console.log('ComfyUI tunnel: http://' + localHost + ':' + localPort + ' -> ' + remoteHost + ':' + remotePort); connect(); });
function stop() { stopping = true; server.close(); connection?.end(); }
process.once('SIGINT', stop); process.once('SIGTERM', stop);

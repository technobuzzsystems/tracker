const { spawn } = require('child_process');

console.log('Starting server...');
const serverProcess = spawn('node', ['src/server.js'], { stdio: 'pipe' });

let serverStarted = false;

serverProcess.stdout.on('data', (data) => {
  const output = data.toString();
  console.log('[Server]:', output.trim());
  if (!serverStarted && output.includes('App running on port')) {
    serverStarted = true;
    console.log('Server is up. Running tests...');
    
    const testProcess = spawn('node', ['test-pdf-and-e2e.js'], { stdio: 'inherit' });
    
    testProcess.on('close', (code) => {
      console.log(`Tests completed with code ${code}. Shutting down server...`);
      serverProcess.kill();
      process.exit(code);
    });
  }
});

serverProcess.stderr.on('data', (data) => {
  console.error('[Server Error]:', data.toString().trim());
});

serverProcess.on('close', (code) => {
  console.log(`[Server] exited with code ${code}`);
  if (!serverStarted) {
    console.error(`Server failed to start with code ${code}`);
    process.exit(1);
  }
});

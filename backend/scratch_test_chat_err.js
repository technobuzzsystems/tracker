const chatService = require('./src/modules/chat/chat.service');
const db = require('./src/config/database');

async function testChat() {
  try {
    const userRes = await db.query("SELECT u.id, u.email, r.name as role FROM users u JOIN roles r ON u.role_id = r.id LIMIT 1");
    const user = userRes.rows[0];
    console.log('Testing handleChatMessage with user:', user.email);

    const result = await chatService.handleChatMessage({
      message: 'Basic salary of EMP001',
      conversationId: null,
      user: user
    });
    console.log('CHAT RESULT:', result);
    process.exit(0);
  } catch (err) {
    console.error('CHAT ERROR:', err);
    process.exit(1);
  }
}

testChat();

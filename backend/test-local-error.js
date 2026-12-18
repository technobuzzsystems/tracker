const axios = require('axios');
async function test() {
  try {
    const loginRes = await axios.post('http://localhost:3000/api/v1/auth/login', {
      email: 'technobuzzsystems@gmail.com',
      password: 'password'
    });
    const token = loginRes.data.token;
    
    try {
      await axios.get('http://localhost:3000/api/v1/tax/form16/summary?year=2026', {
        headers: { Authorization: 'Bearer ' + token }
      });
    } catch(err) {
      console.log('Form 16 Summary Error:', JSON.stringify(err.response ? err.response.data : err.message));
    }
  } catch(e) { console.log('Login error:', e.message); }
}
test();

async function test() {
  try {
    const loginRes = await fetch('http://localhost:3000/api/v1/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'technobuzzsystems@gmail.com', password: 'password' })
    });
    const loginData = await loginRes.json();
    const token = loginData.data.token;
    console.log('Got token');
    const res = await fetch('http://localhost:3000/api/v1/tax/form16/summary?year=2026', {
      headers: { Authorization: 'Bearer ' + token }
    });
    console.log('Status:', res.status);
    const text = await res.text();
    console.log('Body:', text.substring(0, 200));
  } catch(err) { console.log('Err:', err); }
}
test();

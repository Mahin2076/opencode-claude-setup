const request = require('supertest');
const app = require('./index');

describe('JWT Authentication', () => {
  let validToken;

  test('Login with valid credentials', async () => {
    const res = await request(app)
      .post('/login')
      .send({ username: 'admin', password: 'password123' });

    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty('token');
    validToken = res.body.token;
  });

  test('Login with invalid password', async () => {
    const res = await request(app)
      .post('/login')
      .send({ username: 'admin', password: 'wrongpassword' });

    expect(res.status).toBe(401);
    expect(res.body).toEqual({ message: 'Invalid credentials' });
  });

  test('Access protected route with valid token', async () => {
    // First login to get a token
    const loginRes = await request(app)
      .post('/login')
      .send({ username: 'admin', password: 'password123' });

    const token = loginRes.body.token;

    const res = await request(app)
      .get('/protected')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.message).toContain('Welcome');
  });

  test('Access protected route without token', async () => {
    const res = await request(app)
      .get('/protected');

    expect(res.status).toBe(401);
  });

  test('Hello still public', async () => {
    const res = await request(app)
      .get('/hello');

    expect(res.status).toBe(200);
    expect(res.text).toBe('hi there');
  });
});

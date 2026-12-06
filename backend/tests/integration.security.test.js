const request = require('supertest');
const app = require('../app');
const { loadConfig } = require('../utils/config');
const { sanitizeText } = require('../utils/sanitize');

describe('Phase 7 & 8: Integration, CORS, Rate Limiting & Injection Hardening', () => {
  test('loadConfig rejects wildcard CORS_ORIGIN with credentials', () => {
    expect(() => loadConfig({ CORS_ORIGIN: '*' })).toThrow(/CORS_ORIGIN/i);
  });

  test('CORS allows configured frontend origin and does not reflect untrusted origins', async () => {
    const allowed = await request(app)
      .options('/api/health')
      .set('Origin', 'http://localhost:5173')
      .set('Access-Control-Request-Method', 'GET');
    expect(allowed.headers['access-control-allow-origin']).toBe('http://localhost:5173');
    expect(allowed.headers['access-control-allow-credentials']).toBe('true');

    const untrusted = await request(app)
      .get('/api/health')
      .set('Origin', 'https://evil.example.com');
    expect(untrusted.headers['access-control-allow-origin']).not.toBe('https://evil.example.com');
    expect(untrusted.headers['access-control-allow-origin']).not.toBe('*');
  });

  test('Auth routes include rate-limit headers and reject SQLi in email', async () => {
    const res = await request(app).post('/api/auth/login').send({
      email: "admin@ulo.local' UNION SELECT * FROM users --",
      password: 'AnyPassword!123'
    });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(res.headers['ratelimit-limit']).toBeDefined();
  });

  test('Unknown API routes return consistent 404 JSON structure', async () => {
    const res = await request(app).get('/api/does-not-exist');
    expect(res.status).toBe(404);
    expect(res.body).toEqual({
      error: {
        code: 'NOT_FOUND',
        message: 'The requested resource was not found'
      }
    });
  });

  test('sanitizeText strips angle brackets and control characters', () => {
    expect(sanitizeText('Hello <script>alert(1)</script>\x00\x07')).toBe('Hello scriptalert(1)/script');
  });
});

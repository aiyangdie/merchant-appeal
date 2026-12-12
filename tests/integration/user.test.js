import request from 'supertest';
import express from 'express';
import { jest } from '@jest/globals';
import * as db from '../../server/db.js';

// Exercise the actual router without opening a connection to a live database.
const getUserByPhone = jest.fn().mockResolvedValue(null);
const registerUser = jest.fn();
const trackUserAction = jest.fn().mockResolvedValue(undefined);
jest.unstable_mockModule('../../server/db.js', () => ({
  ...db, getUserByPhone, registerUser, trackUserAction,
}));
const { default: userRoutes } = await import('../../server/routes/userRoutes.js');

beforeEach(() => jest.clearAllMocks());

const app = express();
app.use(express.json());
app.use('/api/user', userRoutes);

describe('User API Endpoints', () => {
  
  describe('POST /api/user/register', () => {
    test('should return 400 if phone is missing', async () => {
      const response = await request(app)
        .post('/api/user/register')
        .send({ nickname: 'Test User' });
      
      expect(response.status).toBe(400);
      expect(response.body).toHaveProperty('error');
    });

    test('should return 400 for invalid phone format', async () => {
      const response = await request(app)
        .post('/api/user/register')
        .send({ phone: '12345', nickname: 'Test' });
      
      expect(response.status).toBe(400);
      expect(response.body.error).toContain('手机号');
    });

    test('should return 400 for invalid nickname', async () => {
      const response = await request(app)
        .post('/api/user/register')
        .send({ phone: '13800138000', nickname: 'a' });

      expect(response.status).toBe(400);
      expect(getUserByPhone).not.toHaveBeenCalled();
      expect(registerUser).not.toHaveBeenCalled();
    });

    test('registers a trimmed name and returns only profile fields', async () => {
      const profile = { id: 47, phone: '13800138000', nickname: '测试', balance: 0 };
      registerUser.mockResolvedValueOnce({ isNew: true, user: { ...profile, internal: 'private' } });
      const response = await request(app)
        .post('/api/user/register')
        .send({ phone: profile.phone, nickname: ' 测试 ' });
      expect(response.status).toBe(200);
      expect(registerUser).toHaveBeenCalledWith(profile.phone, profile.nickname);
      expect(response.body.user).toEqual(profile);
      expect(response.body.token).toEqual(expect.any(String));
    });

    test('does not issue a registration token for an existing account', async () => {
      registerUser.mockResolvedValueOnce({ isNew: false, user: { id: 47 } });
      const response = await request(app)
        .post('/api/user/register')
        .send({ phone: '13800138000', nickname: '测试' });
      expect(response.status).toBe(400);
      expect(response.body).not.toHaveProperty('token');
      expect(trackUserAction).not.toHaveBeenCalled();
    });
  });

  describe('POST /api/user/login', () => {
    test('should return 400 if phone is missing', async () => {
      const response = await request(app)
        .post('/api/user/login')
        .send({});
      
      expect(response.status).toBe(400);
      expect(response.body.error).toContain('手机号');
    });

    test('should return 404 for non-existent user', async () => {
      const response = await request(app)
        .post('/api/user/login')
        .send({ phone: '19999999999' });
      
      expect(response.status).toBe(404);
      expect(response.body.error).toContain('未注册');
      expect(getUserByPhone).toHaveBeenCalledWith('19999999999');
    });
  });

  describe('GET /api/user/profile', () => {
    test('should return 401 without auth token', async () => {
      const response = await request(app)
        .get('/api/user/profile');
      
      expect(response.status).toBe(401);
      expect(response.body.error).toContain('登录');
    });

    test('should return 401 with invalid token', async () => {
      const response = await request(app)
        .get('/api/user/profile')
        .set('Authorization', 'Bearer invalid-token');
      
      expect(response.status).toBe(401);
    });
  });
});

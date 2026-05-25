const request = require('supertest');
const express = require('express');
const { createTestDb, createTestApp, cleanupTestDir } = require('./test-setup');
const wishRoutes = require('../routes/wishes');

describe('心愿状态机测试', () => {
  let db;
  let app;
  let testUploadsDir;
  let user1;
  let user2;

  beforeEach(() => {
    db = createTestDb();
    const result = createTestApp(db);
    app = result.app;
    testUploadsDir = result.testUploadsDir;
    app.use('/api/wishes', wishRoutes);
    user1 = db.createUser();
    user2 = db.createUser();
  });

  afterEach(() => {
    cleanupTestDir(testUploadsDir);
  });

  describe('初始状态: open', () => {
    test('创建心愿后状态应为 open', async () => {
      const response = await request(app)
        .post('/api/wishes')
        .send({
          user_id: user1.id,
          title: '测试心愿',
          description: '测试描述',
          category: '学习'
        });

      expect(response.statusCode).toBe(201);
      expect(response.body.status).toBe('open');
      expect(response.body.matched_user_id).toBeNull();
    });

    test('open 状态的心愿可以被其他人认领', async () => {
      const wishResponse = await request(app)
        .post('/api/wishes')
        .send({
          user_id: user1.id,
          title: '测试心愿',
          description: '测试描述',
          category: '学习'
        });

      const matchResponse = await request(app)
        .post(`/api/wishes/${wishResponse.body.id}/match`)
        .send({ user_id: user2.id });

      expect(matchResponse.statusCode).toBe(200);
      expect(matchResponse.body.status).toBe('matched');
    });

    test('open 状态的心愿不能被自己认领', async () => {
      const wishResponse = await request(app)
        .post('/api/wishes')
        .send({
          user_id: user1.id,
          title: '测试心愿',
          description: '测试描述',
          category: '学习'
        });

      const matchResponse = await request(app)
        .post(`/api/wishes/${wishResponse.body.id}/match`)
        .send({ user_id: user1.id });

      expect(matchResponse.statusCode).toBe(400);
      expect(matchResponse.body.error).toBe('不能认领自己发布的心愿');
    });

    test('open 状态的心愿不能直接标记完成', async () => {
      const wishResponse = await request(app)
        .post('/api/wishes')
        .send({
          user_id: user1.id,
          title: '测试心愿',
          description: '测试描述',
          category: '学习'
        });

      const completeResponse = await request(app)
        .post(`/api/wishes/${wishResponse.body.id}/complete`)
        .field('user_id', user2.id)
        .attach('proof', Buffer.from('fake image content'), 'test.jpg');

      expect(completeResponse.statusCode).toBe(403);
      expect(completeResponse.body.error).toBe('只有认领者可以标记完成');
    });
  });

  describe('状态转换: open -> matched', () => {
    test('matched 状态不能再次被认领', async () => {
      const wishResponse = await request(app)
        .post('/api/wishes')
        .send({
          user_id: user1.id,
          title: '测试心愿',
          description: '测试描述',
          category: '学习'
        });

      await request(app)
        .post(`/api/wishes/${wishResponse.body.id}/match`)
        .send({ user_id: user2.id });

      const user3 = db.createUser();
      const secondMatchResponse = await request(app)
        .post(`/api/wishes/${wishResponse.body.id}/match`)
        .send({ user_id: user3.id });

      expect(secondMatchResponse.statusCode).toBe(400);
      expect(secondMatchResponse.body.error).toBe('该心愿已被认领或已完成');
    });

    test('matched 状态的心愿由认领者标记完成', async () => {
      const wishResponse = await request(app)
        .post('/api/wishes')
        .send({
          user_id: user1.id,
          title: '测试心愿',
          description: '测试描述',
          category: '学习'
        });

      await request(app)
        .post(`/api/wishes/${wishResponse.body.id}/match`)
        .send({ user_id: user2.id });

      const completeResponse = await request(app)
        .post(`/api/wishes/${wishResponse.body.id}/complete`)
        .field('user_id', user2.id)
        .attach('proof', Buffer.from('fake image content'), 'test.jpg');

      expect(completeResponse.statusCode).toBe(200);
      expect(completeResponse.body.status).toBe('completed');
      expect(completeResponse.body.completed_proof).toBeTruthy();
    });

    test('matched 状态的心愿不能由发布者标记完成', async () => {
      const wishResponse = await request(app)
        .post('/api/wishes')
        .send({
          user_id: user1.id,
          title: '测试心愿',
          description: '测试描述',
          category: '学习'
        });

      await request(app)
        .post(`/api/wishes/${wishResponse.body.id}/match`)
        .send({ user_id: user2.id });

      const completeResponse = await request(app)
        .post(`/api/wishes/${wishResponse.body.id}/complete`)
        .field('user_id', user1.id)
        .attach('proof', Buffer.from('fake image content'), 'test.jpg');

      expect(completeResponse.statusCode).toBe(403);
      expect(completeResponse.body.error).toBe('只有认领者可以标记完成');
    });
  });

  describe('状态转换: matched -> completed', () => {
    test('completed 状态的心愿可以由发布者关闭', async () => {
      const wishResponse = await request(app)
        .post('/api/wishes')
        .send({
          user_id: user1.id,
          title: '测试心愿',
          description: '测试描述',
          category: '学习'
        });

      await request(app)
        .post(`/api/wishes/${wishResponse.body.id}/match`)
        .send({ user_id: user2.id });

      await request(app)
        .post(`/api/wishes/${wishResponse.body.id}/complete`)
        .field('user_id', user2.id)
        .attach('proof', Buffer.from('fake image content'), 'test.jpg');

      const closeResponse = await request(app)
        .post(`/api/wishes/${wishResponse.body.id}/close`)
        .send({ user_id: user1.id });

      expect(closeResponse.statusCode).toBe(200);
      expect(closeResponse.body.status).toBe('closed');
    });

    test('completed 状态的心愿可以由认领者关闭', async () => {
      const wishResponse = await request(app)
        .post('/api/wishes')
        .send({
          user_id: user1.id,
          title: '测试心愿',
          description: '测试描述',
          category: '学习'
        });

      await request(app)
        .post(`/api/wishes/${wishResponse.body.id}/match`)
        .send({ user_id: user2.id });

      await request(app)
        .post(`/api/wishes/${wishResponse.body.id}/complete`)
        .field('user_id', user2.id)
        .attach('proof', Buffer.from('fake image content'), 'test.jpg');

      const closeResponse = await request(app)
        .post(`/api/wishes/${wishResponse.body.id}/close`)
        .send({ user_id: user2.id });

      expect(closeResponse.statusCode).toBe(200);
      expect(closeResponse.body.status).toBe('closed');
    });

    test('completed 状态的心愿不能被无关用户关闭', async () => {
      const wishResponse = await request(app)
        .post('/api/wishes')
        .send({
          user_id: user1.id,
          title: '测试心愿',
          description: '测试描述',
          category: '学习'
        });

      await request(app)
        .post(`/api/wishes/${wishResponse.body.id}/match`)
        .send({ user_id: user2.id });

      await request(app)
        .post(`/api/wishes/${wishResponse.body.id}/complete`)
        .field('user_id', user2.id)
        .attach('proof', Buffer.from('fake image content'), 'test.jpg');

      const user3 = db.createUser();
      const closeResponse = await request(app)
        .post(`/api/wishes/${wishResponse.body.id}/close`)
        .send({ user_id: user3.id });

      expect(closeResponse.statusCode).toBe(403);
      expect(closeResponse.body.error).toBe('只有相关用户可以操作');
    });

    test('completed 状态的心愿不能被重复认领', async () => {
      const wishResponse = await request(app)
        .post('/api/wishes')
        .send({
          user_id: user1.id,
          title: '测试心愿',
          description: '测试描述',
          category: '学习'
        });

      await request(app)
        .post(`/api/wishes/${wishResponse.body.id}/match`)
        .send({ user_id: user2.id });

      await request(app)
        .post(`/api/wishes/${wishResponse.body.id}/complete`)
        .field('user_id', user2.id)
        .attach('proof', Buffer.from('fake image content'), 'test.jpg');

      const user3 = db.createUser();
      const matchResponse = await request(app)
        .post(`/api/wishes/${wishResponse.body.id}/match`)
        .send({ user_id: user3.id });

      expect(matchResponse.statusCode).toBe(400);
      expect(matchResponse.body.error).toBe('该心愿已被认领或已完成');
    });
  });

  describe('状态转换: completed -> closed', () => {
    test('closed 状态是最终状态', async () => {
      const wishResponse = await request(app)
        .post('/api/wishes')
        .send({
          user_id: user1.id,
          title: '测试心愿',
          description: '测试描述',
          category: '学习'
        });

      await request(app)
        .post(`/api/wishes/${wishResponse.body.id}/match`)
        .send({ user_id: user2.id });

      await request(app)
        .post(`/api/wishes/${wishResponse.body.id}/complete`)
        .field('user_id', user2.id)
        .attach('proof', Buffer.from('fake image content'), 'test.jpg');

      const closeResponse = await request(app)
        .post(`/api/wishes/${wishResponse.body.id}/close`)
        .send({ user_id: user1.id });

      expect(closeResponse.statusCode).toBe(200);

      const secondCloseResponse = await request(app)
        .post(`/api/wishes/${wishResponse.body.id}/close`)
        .send({ user_id: user1.id });

      expect(secondCloseResponse.statusCode).toBe(400);
      expect(secondCloseResponse.body.error).toBe('只能在完成后关闭心愿');
    });
  });

  describe('完整生命周期测试', () => {
    test('心愿完整生命周期: open -> matched -> completed -> closed', async () => {
      let response;

      response = await request(app)
        .post('/api/wishes')
        .send({
          user_id: user1.id,
          title: '完整测试心愿',
          description: '测试完整的心愿生命周期',
          category: '学习'
        });
      expect(response.statusCode).toBe(201);
      expect(response.body.status).toBe('open');
      const wishId = response.body.id;

      response = await request(app)
        .post(`/api/wishes/${wishId}/match`)
        .send({ user_id: user2.id });
      expect(response.statusCode).toBe(200);
      expect(response.body.status).toBe('matched');

      response = await request(app)
        .post(`/api/wishes/${wishId}/complete`)
        .field('user_id', user2.id)
        .attach('proof', Buffer.from('fake image content'), 'test.jpg');
      expect(response.statusCode).toBe(200);
      expect(response.body.status).toBe('completed');
      expect(response.body.completed_at).toBeTruthy();

      response = await request(app)
        .post(`/api/wishes/${wishId}/close`)
        .send({ user_id: user1.id });
      expect(response.statusCode).toBe(200);
      expect(response.body.status).toBe('closed');
    });
  });

  describe('边界条件测试', () => {
    test('不存在的心愿无法认领', async () => {
      const response = await request(app)
        .post('/api/wishes/99999/match')
        .send({ user_id: user1.id });

      expect(response.statusCode).toBe(404);
      expect(response.body.error).toBe('心愿不存在');
    });

    test('认领时缺少 user_id 返回错误', async () => {
      const wishResponse = await request(app)
        .post('/api/wishes')
        .send({
          user_id: user1.id,
          title: '测试心愿',
          description: '测试描述',
          category: '学习'
        });

      const response = await request(app)
        .post(`/api/wishes/${wishResponse.body.id}/match`)
        .send({});

      expect(response.statusCode).toBe(400);
      expect(response.body.error).toBe('缺少用户ID');
    });

    test('关闭已完成的心愿需要相关用户', async () => {
      const wishResponse = await request(app)
        .post('/api/wishes')
        .send({
          user_id: user1.id,
          title: '测试心愿',
          description: '测试描述',
          category: '学习'
        });

      await request(app)
        .post(`/api/wishes/${wishResponse.body.id}/match`)
        .send({ user_id: user2.id });

      await request(app)
        .post(`/api/wishes/${wishResponse.body.id}/complete`)
        .field('user_id', user2.id)
        .attach('proof', Buffer.from('fake image content'), 'test.jpg');

      const user3 = db.createUser();
      const response = await request(app)
        .post(`/api/wishes/${wishResponse.body.id}/close`)
        .send({ user_id: user3.id });

      expect(response.statusCode).toBe(403);
      expect(response.body.error).toBe('只有相关用户可以操作');
    });
  });
});

const request = require('supertest');
const express = require('express');
const sharp = require('sharp');
const { createTestDb, createTestApp, cleanupTestDir } = require('./test-setup');
const wishRoutes = require('../routes/wishes');
const reviewRoutes = require('../routes/reviews');

describe('互评流程测试', () => {
  let db;
  let app;
  let testUploadsDir;
  let user1;
  let user2;
  let wishId;

  beforeEach(async () => {
    db = createTestDb();
    const result = createTestApp(db);
    app = result.app;
    testUploadsDir = result.testUploadsDir;
    app.use('/api/wishes', wishRoutes);
    app.use('/api/reviews', reviewRoutes);
    user1 = db.createUser();
    user2 = db.createUser();

    const wishResponse = await request(app)
      .post('/api/wishes')
      .send({
        user_id: user1.id,
        title: '测试心愿',
        description: '测试描述',
        category: '学习'
      });
    wishId = wishResponse.body.id;

    await request(app)
      .post(`/api/wishes/${wishId}/match`)
      .send({ user_id: user2.id });

    const testImage = await sharp({
      create: {
        width: 100,
        height: 100,
        channels: 3,
        background: { r: 255, g: 0, b: 0 }
      }
    })
      .jpeg({ quality: 80 })
      .toBuffer();

    await request(app)
      .post(`/api/wishes/${wishId}/complete`)
      .field('user_id', user2.id)
      .attach('proof', testImage, 'test.jpg');
  });

  afterEach(() => {
    cleanupTestDir(testUploadsDir);
  });

  describe('评价权限验证', () => {
    test('发布者可以评价实现者', async () => {
      const response = await request(app)
        .post('/api/reviews')
        .send({
          user_id: user1.id,
          wish_id: wishId,
          rating: 5,
          comment: '非常好！'
        });

      expect(response.statusCode).toBe(201);
      expect(response.body.rating).toBe(5);
      expect(response.body.comment).toBe('非常好！');
    });

    test('实现者可以评价发布者', async () => {
      const response = await request(app)
        .post('/api/reviews')
        .send({
          user_id: user2.id,
          wish_id: wishId,
          rating: 4,
          comment: '很不错！'
        });

      expect(response.statusCode).toBe(201);
      expect(response.body.rating).toBe(4);
    });

    test('无关用户不能评价', async () => {
      const user3 = db.createUser();
      const response = await request(app)
        .post('/api/reviews')
        .send({
          user_id: user3.id,
          wish_id: wishId,
          rating: 5,
          comment: '很好！'
        });

      expect(response.statusCode).toBe(403);
      expect(response.body.error).toBe('只有相关用户可以评价');
    });
  });

  describe('评价字段验证', () => {
    test('评分必须在1-5之间', async () => {
      const response0 = await request(app)
        .post('/api/reviews')
        .send({
          user_id: user1.id,
          wish_id: wishId,
          rating: 0,
          comment: '测试'
        });
      expect(response0.statusCode).toBe(400);
      expect(response0.body.error).toBe('评分必须在1-5之间');

      const response6 = await request(app)
        .post('/api/reviews')
        .send({
          user_id: user1.id,
          wish_id: wishId,
          rating: 6,
          comment: '测试'
        });
      expect(response6.statusCode).toBe(400);
    });

    test('缺少必要字段返回错误', async () => {
      const response = await request(app)
        .post('/api/reviews')
        .send({
          user_id: user1.id,
          wish_id: wishId
        });

      expect(response.statusCode).toBe(400);
      expect(response.body.error).toBe('缺少必要字段');
    });

    test('评论是可选的', async () => {
      const response = await request(app)
        .post('/api/reviews')
        .send({
          user_id: user1.id,
          wish_id: wishId,
          rating: 5
        });

      expect(response.statusCode).toBe(201);
      expect(response.body.comment).toBe('');
    });
  });

  describe('重复评价验证', () => {
    test('同一用户不能对同一心愿重复评价', async () => {
      await request(app)
        .post('/api/reviews')
        .send({
          user_id: user1.id,
          wish_id: wishId,
          rating: 5,
          comment: '第一次评价'
        });

      const secondResponse = await request(app)
        .post('/api/reviews')
        .send({
          user_id: user1.id,
          wish_id: wishId,
          rating: 4,
          comment: '第二次评价'
        });

      expect(secondResponse.statusCode).toBe(400);
      expect(secondResponse.body.error).toBe('您已经评价过了');
    });

    test('不同用户可以各自评价', async () => {
      const response1 = await request(app)
        .post('/api/reviews')
        .send({
          user_id: user1.id,
          wish_id: wishId,
          rating: 5,
          comment: '发布者评价'
        });
      expect(response1.statusCode).toBe(201);

      const response2 = await request(app)
        .post('/api/reviews')
        .send({
          user_id: user2.id,
          wish_id: wishId,
          rating: 4,
          comment: '实现者评价'
        });
      expect(response2.statusCode).toBe(201);
    });
  });

  describe('评价对象验证', () => {
    test('发布者评价的对象是实现者', async () => {
      const response = await request(app)
        .post('/api/reviews')
        .send({
          user_id: user1.id,
          wish_id: wishId,
          rating: 5,
          comment: '很好'
        });

      expect(response.statusCode).toBe(201);
      expect(response.body.reviewer_id).toBe(user1.id);
      expect(response.body.reviewee_id).toBe(user2.id);
    });

    test('实现者评价的对象是发布者', async () => {
      const response = await request(app)
        .post('/api/reviews')
        .send({
          user_id: user2.id,
          wish_id: wishId,
          rating: 5,
          comment: '很好'
        });

      expect(response.statusCode).toBe(201);
      expect(response.body.reviewer_id).toBe(user2.id);
      expect(response.body.reviewee_id).toBe(user1.id);
    });

    test('不存在的心愿无法评价', async () => {
      const response = await request(app)
        .post('/api/reviews')
        .send({
          user_id: user1.id,
          wish_id: 99999,
          rating: 5,
          comment: '测试'
        });

      expect(response.statusCode).toBe(404);
      expect(response.body.error).toBe('心愿不存在');
    });
  });

  describe('流程卡住问题修复', () => {
    test('发布者可以在 completed 状态直接关闭心愿（无需等待对方评价）', async () => {
      const closeResponse = await request(app)
        .post(`/api/wishes/${wishId}/close`)
        .send({ user_id: user1.id });

      expect(closeResponse.statusCode).toBe(200);
      expect(closeResponse.body.status).toBe('closed');
    });

    test('实现者也可以在 completed 状态直接关闭心愿', async () => {
      const closeResponse = await request(app)
        .post(`/api/wishes/${wishId}/close`)
        .send({ user_id: user2.id });

      expect(closeResponse.statusCode).toBe(200);
      expect(closeResponse.body.status).toBe('closed');
    });

    test('即使一方已经评价，另一方仍能关闭心愿', async () => {
      await request(app)
        .post('/api/reviews')
        .send({
          user_id: user1.id,
          wish_id: wishId,
          rating: 5,
          comment: '发布者评价了'
        });

      const closeResponse = await request(app)
        .post(`/api/wishes/${wishId}/close`)
        .send({ user_id: user2.id });

      expect(closeResponse.statusCode).toBe(200);
      expect(closeResponse.body.status).toBe('closed');
    });

    test('双方都不评价时，发布者和实现者都能关闭心愿', async () => {
      const closeByFulfiller = await request(app)
        .post(`/api/wishes/${wishId}/close`)
        .send({ user_id: user2.id });

      expect(closeByFulfiller.statusCode).toBe(200);
      expect(closeByFulfiller.body.status).toBe('closed');
    });

    test('关闭心愿后，心愿详情中仍能看到已有的评价', async () => {
      await request(app)
        .post('/api/reviews')
        .send({
          user_id: user1.id,
          wish_id: wishId,
          rating: 5,
          comment: '测试评价'
        });

      await request(app)
        .post(`/api/wishes/${wishId}/close`)
        .send({ user_id: user1.id });

      const detailResponse = await request(app)
        .get(`/api/wishes/${wishId}`);

      expect(detailResponse.statusCode).toBe(200);
      expect(detailResponse.body.reviews.length).toBe(1);
      expect(detailResponse.body.reviews[0].comment).toBe('测试评价');
    });
  });

  describe('完整互评流程', () => {
    test('完整互评流程：双方都评价后关闭心愿', async () => {
      const posterReview = await request(app)
        .post('/api/reviews')
        .send({
          user_id: user1.id,
          wish_id: wishId,
          rating: 5,
          comment: '非常满意！'
        });
      expect(posterReview.statusCode).toBe(201);

      const fulfillerReview = await request(app)
        .post('/api/reviews')
        .send({
          user_id: user2.id,
          wish_id: wishId,
          rating: 4,
          comment: '合作愉快！'
        });
      expect(fulfillerReview.statusCode).toBe(201);

      const closeResponse = await request(app)
        .post(`/api/wishes/${wishId}/close`)
        .send({ user_id: user1.id });
      expect(closeResponse.statusCode).toBe(200);
      expect(closeResponse.body.status).toBe('closed');

      const detailResponse = await request(app)
        .get(`/api/wishes/${wishId}`);
      expect(detailResponse.body.reviews.length).toBe(2);
    });

    test('只有一方评价时也能正常关闭心愿', async () => {
      await request(app)
        .post('/api/reviews')
        .send({
          user_id: user1.id,
          wish_id: wishId,
          rating: 5,
          comment: '只有我评价了'
        });

      const closeResponse = await request(app)
        .post(`/api/wishes/${wishId}/close`)
        .send({ user_id: user2.id });

      expect(closeResponse.statusCode).toBe(200);
      expect(closeResponse.body.status).toBe('closed');
    });
  });

  describe('用户评价列表', () => {
    test('可以查看用户收到的评价', async () => {
      await request(app)
        .post('/api/reviews')
        .send({
          user_id: user1.id,
          wish_id: wishId,
          rating: 5,
          comment: '对实现者的评价'
        });

      const response = await request(app)
        .get(`/api/reviews/user/${user2.id}`);

      expect(response.statusCode).toBe(200);
      expect(response.body.length).toBe(1);
      expect(response.body[0].rating).toBe(5);
      expect(response.body[0].comment).toBe('对实现者的评价');
    });

    test('评价列表按时间排序', async () => {
      const wish2Response = await request(app)
        .post('/api/wishes')
        .send({
          user_id: user1.id,
          title: '第二个心愿',
          description: '测试描述',
          category: '生活'
        });
      const wish2Id = wish2Response.body.id;

      await request(app)
        .post(`/api/wishes/${wish2Id}/match`)
        .send({ user_id: user2.id });

      const testImage = await sharp({
        create: {
          width: 50,
          height: 50,
          channels: 3,
          background: { r: 0, g: 255, b: 0 }
        }
      })
        .jpeg({ quality: 80 })
        .toBuffer();

      await request(app)
        .post(`/api/wishes/${wish2Id}/complete`)
        .field('user_id', user2.id)
        .attach('proof', testImage, 'test2.jpg');

      await request(app)
        .post('/api/reviews')
        .send({
          user_id: user1.id,
          wish_id: wishId,
          rating: 5,
          comment: '第一个评价'
        });

      await new Promise(resolve => setTimeout(resolve, 100));

      await request(app)
        .post('/api/reviews')
        .send({
          user_id: user1.id,
          wish_id: wish2Id,
          rating: 4,
          comment: '第二个评价'
        });

      const response = await request(app)
        .get(`/api/reviews/user/${user2.id}`);

      expect(response.statusCode).toBe(200);
      expect(response.body.length).toBe(2);
      expect(response.body[0].comment).toBe('第二个评价');
      expect(response.body[1].comment).toBe('第一个评价');
    });
  });
});

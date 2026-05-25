const request = require('supertest');
const express = require('express');
const { createTestDb, createTestApp, cleanupTestDir } = require('./test-setup');
const wishRoutes = require('../routes/wishes');

describe('心愿过期检查测试', () => {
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

  describe('过期心愿检测', () => {
    test('7天内的心愿可以正常认领', async () => {
      const sixDaysAgo = new Date(Date.now() - 6 * 24 * 60 * 60 * 1000);
      const wish = db.createWish(user1.id, '测试心愿', '测试描述', '学习', 'open', sixDaysAgo.toISOString());

      const response = await request(app)
        .post(`/api/wishes/${wish.id}/match`)
        .send({ user_id: user2.id });

      expect(response.statusCode).toBe(200);
      expect(response.body.status).toBe('matched');
    });

    test('刚超过7天的心愿不能认领', async () => {
      const eightDaysAgo = new Date(Date.now() - 8 * 24 * 60 * 60 * 1000);
      const wish = db.createWish(user1.id, '过期心愿', '测试描述', '学习', 'open', eightDaysAgo.toISOString());

      const response = await request(app)
        .post(`/api/wishes/${wish.id}/match`)
        .send({ user_id: user2.id });

      expect(response.statusCode).toBe(400);
      expect(response.body.error).toBe('该心愿已过期');
    });

    test('正好7天的心愿不能认领', async () => {
      const exactlySevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
      const wish = db.createWish(user1.id, '7天的心愿', '测试描述', '学习', 'open', exactlySevenDaysAgo.toISOString());

      const response = await request(app)
        .post(`/api/wishes/${wish.id}/match`)
        .send({ user_id: user2.id });

      expect(response.statusCode).toBe(400);
      expect(response.body.error).toBe('该心愿已过期');
    });

    test('已认领的心愿即使超过7天也不会被标记为过期', async () => {
      const tenDaysAgo = new Date(Date.now() - 10 * 24 * 60 * 60 * 1000);
      const wish = db.createWish(user1.id, '已认领的心愿', '测试描述', '学习', 'matched', tenDaysAgo.toISOString());
      wish.matched_user_id = user2.id;

      const jpgBuffer = Buffer.from([0xFF, 0xD8, 0xFF, 0xE0, 0x00, 0x10, 0x4A, 0x46, 0x49, 0x46]);
      const response = await request(app)
        .post(`/api/wishes/${wish.id}/complete`)
        .field('user_id', user2.id)
        .attach('proof', jpgBuffer, 'test.jpg');

      expect(response.statusCode).toBe(200);
      expect(response.body.status).toBe('completed');
    });

    test('新创建的心愿没有过期', async () => {
      const response = await request(app)
        .post('/api/wishes')
        .send({
          user_id: user1.id,
          title: '新心愿',
          description: '测试描述',
          category: '学习'
        });

      expect(response.statusCode).toBe(201);
      const wishId = response.body.id;

      const matchResponse = await request(app)
        .post(`/api/wishes/${wishId}/match`)
        .send({ user_id: user2.id });

      expect(matchResponse.statusCode).toBe(200);
    });
  });

  describe('过期心愿列表过滤', () => {
    test('公共心愿列表不显示过期心愿', async () => {
      const recentWish = db.createWish(user1.id, '近期心愿', '测试描述', '学习', 'open', new Date().toISOString());
      const expiredWish = db.createWish(user1.id, '过期心愿', '测试描述', '学习', 'open', new Date(Date.now() - 10 * 24 * 60 * 60 * 1000).toISOString());

      const response = await request(app)
        .get('/api/wishes?status=open');

      expect(response.statusCode).toBe(200);
      const wishIds = response.body.wishes.map(w => w.id);
      
      expect(wishIds).toContain(recentWish.id);
      expect(wishIds).not.toContain(expiredWish.id);
    });

    test('用户查看自己的心愿时可以看到过期的心愿', async () => {
      const recentWish = db.createWish(user1.id, '近期心愿', '测试描述', '学习', 'open', new Date().toISOString());
      const expiredWish = db.createWish(user1.id, '过期心愿', '测试描述', '学习', 'open', new Date(Date.now() - 10 * 24 * 60 * 60 * 1000).toISOString());

      const response = await request(app)
        .get(`/api/wishes?userId=${user1.id}`);

      expect(response.statusCode).toBe(200);
      const wishIds = response.body.wishes.map(w => w.id);
      
      expect(wishIds).toContain(recentWish.id);
      expect(wishIds).toContain(expiredWish.id);
    });

    test('随机匹配不返回过期心愿', async () => {
      for (let i = 0; i < 5; i++) {
        db.createWish(user1.id, `过期心愿${i}`, '测试描述', '学习', 'open', new Date(Date.now() - 10 * 24 * 60 * 60 * 1000).toISOString());
      }

      const response = await request(app)
        .get(`/api/wishes/random?excludeUserId=${user1.id}`);

      expect(response.statusCode).toBe(200);
      expect(response.body).toBeNull();
    });

    test('随机匹配只返回未过期的心愿', async () => {
      for (let i = 0; i < 3; i++) {
        db.createWish(user1.id, `过期心愿${i}`, '测试描述', '学习', 'open', new Date(Date.now() - 10 * 24 * 60 * 60 * 1000).toISOString());
      }
      const validWish = db.createWish(user1.id, '有效心愿', '测试描述', '学习', 'open', new Date().toISOString());

      const response = await request(app)
        .get(`/api/wishes/random?excludeUserId=${user2.id}`);

      expect(response.statusCode).toBe(200);
      expect(response.body).not.toBeNull();
      expect(response.body.id).toBe(validWish.id);
    });
  });

  describe('过期心愿统计', () => {
    test('统计数据不计算过期心愿为开放状态', async () => {
      db.createWish(user1.id, '有效心愿', '测试描述', '学习', 'open', new Date().toISOString());
      db.createWish(user1.id, '过期心愿1', '测试描述', '学习', 'open', new Date(Date.now() - 10 * 24 * 60 * 60 * 1000).toISOString());
      db.createWish(user1.id, '过期心愿2', '测试描述', '学习', 'open', new Date(Date.now() - 8 * 24 * 60 * 60 * 1000).toISOString());

      const response = await request(app)
        .get('/api/wishes/stats');

      expect(response.statusCode).toBe(200);
      expect(response.body.total).toBe(3);
      expect(response.body.open).toBe(1);
    });

    test('已完成的心愿不计入开放状态', async () => {
      const matchedWish = db.createWish(user1.id, '已匹配心愿', '测试描述', '学习', 'matched', new Date(Date.now() - 10 * 24 * 60 * 60 * 1000).toISOString());
      matchedWish.matched_user_id = user2.id;

      db.createWish(user1.id, '已完成心愿', '测试描述', '学习', 'completed', new Date(Date.now() - 10 * 24 * 60 * 60 * 1000).toISOString());

      const response = await request(app)
        .get('/api/wishes/stats');

      expect(response.statusCode).toBe(200);
      expect(response.body.open).toBe(0);
      expect(response.body.completed).toBe(1);
    });
  });

  describe('is_expired 字段测试', () => {
    test('心愿详情接口返回 is_expired 字段', async () => {
      const recentWish = db.createWish(user1.id, '近期心愿', '测试描述', '学习', 'open', new Date().toISOString());

      const response = await request(app)
        .get(`/api/wishes/${recentWish.id}`);

      expect(response.statusCode).toBe(200);
      expect(response.body.is_expired).toBeDefined();
      expect(response.body.is_expired).toBe(false);
    });

    test('未过期的心愿 is_expired 为 false', async () => {
      const sixDaysAgo = new Date(Date.now() - 6 * 24 * 60 * 60 * 1000);
      const wish = db.createWish(user1.id, '6天前的心愿', '测试描述', '学习', 'open', sixDaysAgo.toISOString());

      const response = await request(app)
        .get(`/api/wishes/${wish.id}`);

      expect(response.statusCode).toBe(200);
      expect(response.body.is_expired).toBe(false);
    });

    test('已过期的心愿 is_expired 为 true', async () => {
      const tenDaysAgo = new Date(Date.now() - 10 * 24 * 60 * 60 * 1000);
      const wish = db.createWish(user1.id, '10天前的心愿', '测试描述', '学习', 'open', tenDaysAgo.toISOString());

      const response = await request(app)
        .get(`/api/wishes/${wish.id}`);

      expect(response.statusCode).toBe(200);
      expect(response.body.is_expired).toBe(true);
    });

    test('正好7天的心愿 is_expired 为 true', async () => {
      const exactlySevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
      const wish = db.createWish(user1.id, '正好7天的心愿', '测试描述', '学习', 'open', exactlySevenDaysAgo.toISOString());

      const response = await request(app)
        .get(`/api/wishes/${wish.id}`);

      expect(response.statusCode).toBe(200);
      expect(response.body.is_expired).toBe(true);
    });

    test('已认领的心愿即使超过7天 is_expired 也为 false', async () => {
      const tenDaysAgo = new Date(Date.now() - 10 * 24 * 60 * 60 * 1000);
      const wish = db.createWish(user1.id, '已认领的心愿', '测试描述', '学习', 'matched', tenDaysAgo.toISOString());
      wish.matched_user_id = user2.id;

      const response = await request(app)
        .get(`/api/wishes/${wish.id}`);

      expect(response.statusCode).toBe(200);
      expect(response.body.is_expired).toBe(false);
    });

    test('已完成的心愿 is_expired 为 false', async () => {
      const tenDaysAgo = new Date(Date.now() - 10 * 24 * 60 * 60 * 1000);
      const wish = db.createWish(user1.id, '已完成的心愿', '测试描述', '学习', 'completed', tenDaysAgo.toISOString());
      wish.matched_user_id = user2.id;

      const response = await request(app)
        .get(`/api/wishes/${wish.id}`);

      expect(response.statusCode).toBe(200);
      expect(response.body.is_expired).toBe(false);
    });

    test('已关闭的心愿 is_expired 为 false', async () => {
      const tenDaysAgo = new Date(Date.now() - 10 * 24 * 60 * 60 * 1000);
      const wish = db.createWish(user1.id, '已关闭的心愿', '测试描述', '学习', 'closed', tenDaysAgo.toISOString());
      wish.matched_user_id = user2.id;

      const response = await request(app)
        .get(`/api/wishes/${wish.id}`);

      expect(response.statusCode).toBe(200);
      expect(response.body.is_expired).toBe(false);
    });

    test('心愿列表接口也返回 is_expired 字段', async () => {
      db.createWish(user1.id, '测试心愿', '测试描述', '学习', 'open', new Date().toISOString());

      const response = await request(app)
        .get('/api/wishes?status=open');

      expect(response.statusCode).toBe(200);
      expect(response.body.wishes.length).toBeGreaterThan(0);
      expect(response.body.wishes[0].is_expired).toBeDefined();
    });
  });

  describe('过期心愿详情页行为', () => {
    test('过期心愿的详情可以正常访问', async () => {
      const tenDaysAgo = new Date(Date.now() - 10 * 24 * 60 * 60 * 1000);
      const wish = db.createWish(user1.id, '过期心愿', '测试描述', '学习', 'open', tenDaysAgo.toISOString());

      const response = await request(app)
        .get(`/api/wishes/${wish.id}`);

      expect(response.statusCode).toBe(200);
      expect(response.body.id).toBe(wish.id);
      expect(response.body.is_expired).toBe(true);
    });

    test('过期心愿不能被认领', async () => {
      const tenDaysAgo = new Date(Date.now() - 10 * 24 * 60 * 60 * 1000);
      const wish = db.createWish(user1.id, '过期心愿', '测试描述', '学习', 'open', tenDaysAgo.toISOString());

      const response = await request(app)
        .post(`/api/wishes/${wish.id}/match`)
        .send({ user_id: user2.id });

      expect(response.statusCode).toBe(400);
      expect(response.body.error).toBe('该心愿已过期');
    });

    test('用户可以查看自己发布的过期心愿', async () => {
      const tenDaysAgo = new Date(Date.now() - 10 * 24 * 60 * 60 * 1000);
      const wish = db.createWish(user1.id, '我的过期心愿', '测试描述', '学习', 'open', tenDaysAgo.toISOString());

      const response = await request(app)
        .get(`/api/wishes?userId=${user1.id}`);

      expect(response.statusCode).toBe(200);
      const wishIds = response.body.wishes.map(w => w.id);
      expect(wishIds).toContain(wish.id);
    });
  });
});

const request = require('supertest');
const { 
  app, 
  isWishExpired, 
  shouldAutoCompleteReview,
  getAvailablePendingWishes,
  createTestWish,
  WISH_EXPIRE_DAYS,
  REVIEW_TIMEOUT_DAYS,
  wishes,
  reviews
} = require('../server');

describe('心愿状态机测试', () => {
  describe('1. 基础状态流转测试', () => {
    test('新建心愿状态应为 pending', async () => {
      const res = await request(app)
        .post('/api/wishes')
        .send({ content: '测试心愿', anonymousName: '测试用户' });
      
      expect(res.status).toBe(201);
      expect(res.body.status).toBe('pending');
      expect(res.body.anonymousName).toBe('测试用户');
    });

    test('pending 状态心愿可以被认领', async () => {
      const wish = createTestWish({ status: 'pending' });
      
      const res = await request(app)
        .put(`/api/wishes/${wish.id}/claim`)
        .send({ claimerName: '好心人' });
      
      expect(res.status).toBe(200);
      expect(res.body.status).toBe('claimed');
      expect(res.body.claimedBy).toBe('好心人');
      expect(res.body.claimedAt).toBeDefined();
    });

    test('claimed 状态心愿可以完成', async () => {
      const wish = createTestWish({ 
        status: 'claimed',
        claimedBy: '好心人',
        claimedAt: new Date().toISOString()
      });
      
      const res = await request(app)
        .put(`/api/wishes/${wish.id}/complete`)
        .attach('proof', Buffer.from('fake image'), 'test.jpg');
      
      expect(res.status).toBe(200);
      expect(res.body.status).toBe('completed');
      expect(res.body.completedAt).toBeDefined();
      expect(res.body.proofImage).toBeDefined();
    });

    test('completed 状态心愿可以评价', async () => {
      const wish = createTestWish({ 
        status: 'completed',
        completedAt: new Date().toISOString()
      });
      
      const res = await request(app)
        .post(`/api/wishes/${wish.id}/review`)
        .send({
          rating: 5,
          comment: '非常棒！',
          reviewerName: '评价者',
          reviewerRole: 'creator'
        });
      
      expect(res.status).toBe(201);
      expect(res.body.reviewStatus).toBeDefined();
    });

    test('双方评价后状态变为 reviewed', async () => {
      const wish = createTestWish({ 
        status: 'completed',
        completedAt: new Date().toISOString()
      });
      
      await request(app)
        .post(`/api/wishes/${wish.id}/review`)
        .send({ rating: 5, reviewerRole: 'creator' });
      
      const res = await request(app)
        .post(`/api/wishes/${wish.id}/review`)
        .send({ rating: 5, reviewerRole: 'claimer' });
      
      expect(res.body.reviewStatus.isFullyReviewed).toBe(true);
      
      const updatedWish = wishes.find(w => w.id === wish.id);
      expect(updatedWish.status).toBe('reviewed');
    });
  });

  describe('2. 心愿过期机制测试', () => {
    test('新建心愿未过期', () => {
      const wish = createTestWish();
      expect(isWishExpired(wish)).toBe(false);
    });

    test('超过过期时间的心愿标记为过期', () => {
      const expiredDate = new Date(Date.now() - (WISH_EXPIRE_DAYS + 1) * 24 * 60 * 60 * 1000);
      const wish = createTestWish({
        createdAt: expiredDate.toISOString(),
        expireAt: new Date(expiredDate.getTime() + WISH_EXPIRE_DAYS * 24 * 60 * 60 * 1000).toISOString()
      });
      
      expect(isWishExpired(wish)).toBe(true);
    });

    test('已认领的心愿不会过期', () => {
      const expiredDate = new Date(Date.now() - (WISH_EXPIRE_DAYS + 1) * 24 * 60 * 60 * 1000);
      const wish = createTestWish({
        status: 'claimed',
        createdAt: expiredDate.toISOString()
      });
      
      expect(isWishExpired(wish)).toBe(false);
    });

    test('已完成的心愿不会过期', () => {
      const expiredDate = new Date(Date.now() - (WISH_EXPIRE_DAYS + 1) * 24 * 60 * 60 * 1000);
      const wish = createTestWish({
        status: 'completed',
        createdAt: expiredDate.toISOString()
      });
      
      expect(isWishExpired(wish)).toBe(false);
    });

    test('过期心愿无法认领', async () => {
      const expiredDate = new Date(Date.now() - (WISH_EXPIRE_DAYS + 1) * 24 * 60 * 60 * 1000);
      const wish = createTestWish({
        createdAt: expiredDate.toISOString(),
        expireAt: new Date(expiredDate.getTime() + WISH_EXPIRE_DAYS * 24 * 60 * 60 * 1000).toISOString()
      });
      
      const res = await request(app)
        .put(`/api/wishes/${wish.id}/claim`)
        .send({ claimerName: '好心人' });
      
      expect(res.status).toBe(400);
      expect(res.body.error).toContain('expired');
    });

    test('getAvailablePendingWishes 过滤过期心愿', () => {
      const expiredDate = new Date(Date.now() - (WISH_EXPIRE_DAYS + 1) * 24 * 60 * 60 * 1000);
      
      createTestWish();
      createTestWish({
        createdAt: expiredDate.toISOString(),
        expireAt: new Date(expiredDate.getTime() + WISH_EXPIRE_DAYS * 24 * 60 * 60 * 1000).toISOString()
      });
      
      const available = getAvailablePendingWishes();
      expect(available.length).toBe(1);
    });

    test('随机匹配不返回过期心愿', async () => {
      const expiredDate = new Date(Date.now() - (WISH_EXPIRE_DAYS + 1) * 24 * 60 * 60 * 1000);
      createTestWish({
        createdAt: expiredDate.toISOString(),
        expireAt: new Date(expiredDate.getTime() + WISH_EXPIRE_DAYS * 24 * 60 * 60 * 1000).toISOString()
      });
      
      const res = await request(app).get('/api/wishes/random/match');
      expect(res.status).toBe(404);
    });
  });

  describe('3. 评价超时机制测试', () => {
    test('刚完成的心不应触发自动评价', () => {
      const wish = createTestWish({
        status: 'completed',
        completedAt: new Date().toISOString()
      });
      
      expect(shouldAutoCompleteReview(wish)).toBe(false);
    });

    test('超过评价超时时间的心愿可自动评价', () => {
      const timeoutDate = new Date(Date.now() - (REVIEW_TIMEOUT_DAYS + 1) * 24 * 60 * 60 * 1000);
      const wish = createTestWish({
        status: 'completed',
        completedAt: timeoutDate.toISOString()
      });
      
      expect(shouldAutoCompleteReview(wish)).toBe(true);
    });

    test('未完成的心愿不能自动评价', () => {
      const timeoutDate = new Date(Date.now() - (REVIEW_TIMEOUT_DAYS + 1) * 24 * 60 * 60 * 1000);
      const wish = createTestWish({
        status: 'claimed',
        completedAt: timeoutDate.toISOString()
      });
      
      expect(shouldAutoCompleteReview(wish)).toBe(false);
    });

    test('自动评价接口超时前调用失败', async () => {
      const wish = createTestWish({
        status: 'completed',
        completedAt: new Date().toISOString()
      });
      
      const res = await request(app)
        .post(`/api/wishes/${wish.id}/auto-review`);
      
      expect(res.status).toBe(400);
    });

    test('自动评价接口超时后调用成功', async () => {
      const timeoutDate = new Date(Date.now() - (REVIEW_TIMEOUT_DAYS + 1) * 24 * 60 * 60 * 1000);
      const wish = createTestWish({
        status: 'completed',
        completedAt: timeoutDate.toISOString()
      });
      
      const res = await request(app)
        .post(`/api/wishes/${wish.id}/auto-review`);
      
      expect(res.status).toBe(200);
      expect(res.body.message).toContain('Auto review completed');
    });

    test('自动评价为5星好评', async () => {
      const timeoutDate = new Date(Date.now() - (REVIEW_TIMEOUT_DAYS + 1) * 24 * 60 * 60 * 1000);
      const wish = createTestWish({
        status: 'completed',
        completedAt: timeoutDate.toISOString()
      });
      
      await request(app).post(`/api/wishes/${wish.id}/auto-review`);
      
      const wishReviews = reviews.filter(r => r.wishId === wish.id);
      expect(wishReviews.length).toBeGreaterThan(0);
      wishReviews.forEach(review => {
        expect(review.rating).toBe(5);
        expect(review.isAutoReview).toBe(true);
      });
    });

    test('自动评价后状态变为 reviewed', async () => {
      const timeoutDate = new Date(Date.now() - (REVIEW_TIMEOUT_DAYS + 1) * 24 * 60 * 60 * 1000);
      const wish = createTestWish({
        status: 'completed',
        completedAt: timeoutDate.toISOString()
      });
      
      await request(app).post(`/api/wishes/${wish.id}/auto-review`);
      
      const updatedWish = wishes.find(w => w.id === wish.id);
      expect(updatedWish.status).toBe('reviewed');
    });
  });

  describe('4. 状态流转边界测试', () => {
    test('已认领的心愿不能再次认领', async () => {
      const wish = createTestWish({
        status: 'claimed',
        claimedBy: '第一个人'
      });
      
      const res = await request(app)
        .put(`/api/wishes/${wish.id}/claim`)
        .send({ claimerName: '第二个人' });
      
      expect(res.status).toBe(400);
    });

    test('未认领的心愿不能直接完成', async () => {
      const wish = createTestWish({ status: 'pending' });
      
      const res = await request(app)
        .put(`/api/wishes/${wish.id}/complete`)
        .attach('proof', Buffer.from('fake'), 'test.jpg');
      
      expect(res.status).toBe(400);
    });

    test('同一身份不能重复评价', async () => {
      const wish = createTestWish({ status: 'completed' });
      
      await request(app)
        .post(`/api/wishes/${wish.id}/review`)
        .send({ rating: 5, reviewerRole: 'creator' });
      
      const res = await request(app)
        .post(`/api/wishes/${wish.id}/review`)
        .send({ rating: 4, reviewerRole: 'creator' });
      
      expect(res.status).toBe(400);
    });

    test('不存在的心愿返回404', async () => {
      const res = await request(app).get('/api/wishes/nonexistent-id');
      expect(res.status).toBe(404);
    });
  });

  describe('5. 统计功能测试', () => {
    test('统计正确反映各状态数量', async () => {
      createTestWish({ status: 'pending' });
      createTestWish({ status: 'pending' });
      createTestWish({ status: 'claimed' });
      createTestWish({ status: 'completed' });
      createTestWish({ status: 'reviewed' });
      
      const res = await request(app).get('/api/stats');
      
      expect(res.body.total).toBe(5);
      expect(res.body.pending).toBe(2);
      expect(res.body.claimed).toBe(1);
      expect(res.body.completed).toBe(1);
      expect(res.body.reviewed).toBe(1);
    });

    test('availablePending 排除过期心愿', async () => {
      const expiredDate = new Date(Date.now() - (WISH_EXPIRE_DAYS + 1) * 24 * 60 * 60 * 1000);
      
      createTestWish();
      createTestWish({
        createdAt: expiredDate.toISOString(),
        expireAt: new Date(expiredDate.getTime() + WISH_EXPIRE_DAYS * 24 * 60 * 60 * 1000).toISOString()
      });
      
      const res = await request(app).get('/api/stats');
      expect(res.body.availablePending).toBe(1);
      expect(res.body.expired).toBe(1);
    });
  });
});

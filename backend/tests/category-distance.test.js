const request = require('supertest');
const { 
  app, 
  createTestWish,
  WISH_CATEGORIES,
  calculateDistance,
  resetTestData
} = require('../server');

describe('心愿分类与距离筛选测试', () => {
  beforeEach(() => {
    resetTestData();
  });

  describe('1. 分类功能测试', () => {
    test('获取分类列表API', async () => {
      const res = await request(app).get('/api/categories');
      
      expect(res.status).toBe(200);
      expect(Array.isArray(res.body)).toBe(true);
      expect(res.body.length).toBeGreaterThan(0);
      expect(res.body[0]).toHaveProperty('id');
      expect(res.body[0]).toHaveProperty('name');
      expect(res.body[0]).toHaveProperty('icon');
    });

    test('创建心愿时指定分类', async () => {
      const res = await request(app)
        .post('/api/wishes')
        .send({
          content: '测试分类心愿',
          category: 'help',
          anonymousName: '测试用户'
        });
      
      expect(res.status).toBe(201);
      expect(res.body.category).toBe('help');
      expect(res.body.categoryName).toBe('求助');
      expect(res.body.categoryIcon).toBe('🆘');
    });

    test('无效分类默认使用other', async () => {
      const res = await request(app)
        .post('/api/wishes')
        .send({
          content: '测试无效分类',
          category: 'invalid_category'
        });
      
      expect(res.status).toBe(201);
      expect(res.body.category).toBe('other');
      expect(res.body.categoryName).toBe('其他');
    });

    test('按分类筛选心愿', async () => {
      createTestWish({ category: 'help', categoryName: '求助', categoryIcon: '🆘' });
      createTestWish({ category: 'give', categoryName: '赠送', categoryIcon: '🎁' });
      createTestWish({ category: 'service', categoryName: '服务', categoryIcon: '🛠️' });

      const res = await request(app)
        .get('/api/wishes')
        .query({ category: 'help' });
      
      expect(res.status).toBe(200);
      expect(res.body.length).toBe(1);
      expect(res.body[0].category).toBe('help');
    });

    test('所有分类都能正确存储', async () => {
      for (const cat of WISH_CATEGORIES) {
        const res = await request(app)
          .post('/api/wishes')
          .send({
            content: `测试${cat.name}分类`,
            category: cat.id
          });
        
        expect(res.body.category).toBe(cat.id);
        expect(res.body.categoryName).toBe(cat.name);
        expect(res.body.categoryIcon).toBe(cat.icon);
      }
    });
  });

  describe('2. 位置与距离功能测试', () => {
    test('创建心愿时保存位置信息', async () => {
      const res = await request(app)
        .post('/api/wishes')
        .send({
          content: '测试位置心愿',
          location: { lat: 39.9042, lng: 116.4074 },
          locationName: '北京市中心'
        });
      
      expect(res.status).toBe(201);
      expect(res.body.location).toEqual({ lat: 39.9042, lng: 116.4074 });
      expect(res.body.locationName).toBe('北京市中心');
    });

    test('calculateDistance 计算距离函数正常工作', () => {
      const dist1 = calculateDistance(39.9042, 116.4074, 39.9142, 116.4174);
      expect(dist1).toBeGreaterThan(0);
      expect(dist1).toBeLessThan(5);

      const dist2 = calculateDistance(39.9042, 116.4074, 31.2304, 121.4737);
      expect(dist2).toBeGreaterThan(1000);

      const dist3 = calculateDistance(39.9042, 116.4074, 39.9042, 116.4074);
      expect(dist3).toBe(0);
    });

    test('按距离筛选心愿', async () => {
      createTestWish({
        content: '附近的心愿',
        location: { lat: 39.9052, lng: 116.4084 }
      });

      createTestWish({
        content: '较远的心愿',
        location: { lat: 40.1000, lng: 116.6000 }
      });

      const res = await request(app)
        .get('/api/wishes')
        .query({
          lat: 39.9042,
          lng: 116.4074,
          maxDistance: 5
        });
      
      expect(res.status).toBe(200);
      expect(res.body.length).toBe(1);
      expect(res.body[0].content).toBe('附近的心愿');
    });

    test('返回的心愿包含距离信息', async () => {
      createTestWish({
        content: '带位置的心愿',
        location: { lat: 39.9052, lng: 116.4084 }
      });

      const res = await request(app)
        .get('/api/wishes')
        .query({
          lat: 39.9042,
          lng: 116.4074
        });
      
      expect(res.body[0].distance).toBeDefined();
      expect(typeof res.body[0].distance).toBe('number');
    });

    test('心愿按距离升序排序', async () => {
      createTestWish({
        content: '最远',
        location: { lat: 40.0, lng: 116.5 }
      });
      createTestWish({
        content: '最近',
        location: { lat: 39.905, lng: 116.408 }
      });
      createTestWish({
        content: '中间',
        location: { lat: 39.95, lng: 116.45 }
      });

      const res = await request(app)
        .get('/api/wishes')
        .query({
          lat: 39.9042,
          lng: 116.4074
        });
      
      expect(res.body[0].content).toBe('最近');
      expect(res.body[1].content).toBe('中间');
      expect(res.body[2].content).toBe('最远');
    });

    test('没有位置的心愿排在最后', async () => {
      createTestWish({
        content: '有位置',
        location: { lat: 39.905, lng: 116.408 }
      });
      createTestWish({
        content: '无位置',
        location: null
      });

      const res = await request(app)
        .get('/api/wishes')
        .query({
          lat: 39.9042,
          lng: 116.4074
        });
      
      expect(res.body[0].content).toBe('有位置');
      expect(res.body[1].content).toBe('无位置');
      expect(res.body[1].distance).toBeNull();
    });
  });

  describe('3. 组合筛选测试', () => {
    test('分类和距离组合筛选', async () => {
      createTestWish({
        content: '附近的求助',
        category: 'help',
        location: { lat: 39.905, lng: 116.408 }
      });
      createTestWish({
        content: '较远的求助',
        category: 'help',
        location: { lat: 40.1, lng: 116.6 }
      });
      createTestWish({
        content: '附近的赠送',
        category: 'give',
        location: { lat: 39.906, lng: 116.409 }
      });

      const res = await request(app)
        .get('/api/wishes')
        .query({
          category: 'help',
          lat: 39.9042,
          lng: 116.4074,
          maxDistance: 5
        });
      
      expect(res.status).toBe(200);
      expect(res.body.length).toBe(1);
      expect(res.body[0].content).toBe('附近的求助');
    });

    test('状态和分类组合筛选', async () => {
      createTestWish({ status: 'pending', category: 'help' });
      createTestWish({ status: 'claimed', category: 'help' });
      createTestWish({ status: 'pending', category: 'give' });

      const res = await request(app)
        .get('/api/wishes')
        .query({ status: 'pending', category: 'help' });
      
      expect(res.status).toBe(200);
      expect(res.body.length).toBe(1);
    });
  });

  describe('4. 随机匹配筛选测试', () => {
    test('随机匹配支持分类筛选', async () => {
      for (let i = 0; i < 5; i++) {
        createTestWish({
          content: `求助心愿${i}`,
          category: 'help',
          status: 'pending'
        });
      }
      for (let i = 0; i < 5; i++) {
        createTestWish({
          content: `赠送心愿${i}`,
          category: 'give',
          status: 'pending'
        });
      }

      const res = await request(app)
        .get('/api/wishes/random/match')
        .query({ category: 'help' });
      
      expect(res.status).toBe(200);
      expect(res.body.category).toBe('help');
    });

    test('随机匹配支持距离筛选', async () => {
      createTestWish({
        content: '附近的心愿',
        category: 'help',
        status: 'pending',
        location: { lat: 39.905, lng: 116.408 }
      });
      createTestWish({
        content: '较远的心愿',
        category: 'help',
        status: 'pending',
        location: { lat: 40.1, lng: 116.6 }
      });

      const res = await request(app)
        .get('/api/wishes/random/match')
        .query({
          lat: 39.9042,
          lng: 116.4074,
          maxDistance: 5
        });
      
      expect(res.status).toBe(200);
      expect(res.body.content).toBe('附近的心愿');
    });

    test('分类和距离都不满足时返回404', async () => {
      createTestWish({
        content: '较远的其他心愿',
        category: 'other',
        status: 'pending',
        location: { lat: 40.1, lng: 116.6 }
      });

      const res = await request(app)
        .get('/api/wishes/random/match')
        .query({
          category: 'help',
          lat: 39.9042,
          lng: 116.4074,
          maxDistance: 5
        });
      
      expect(res.status).toBe(404);
    });
  });

  describe('5. 边界条件测试', () => {
    test('maxDistance参数默认值工作', async () => {
      createTestWish({
        content: '10公里内',
        location: { lat: 39.95, lng: 116.45 }
      });
      createTestWish({
        content: '超过10公里',
        location: { lat: 40.1, lng: 116.6 }
      });

      const res = await request(app)
        .get('/api/wishes')
        .query({
          lat: 39.9042,
          lng: 116.4074
        });
      
      expect(res.body.some(w => w.content === '10公里内')).toBe(true);
    });

    test('距离正好等于maxDistance时包含', async () => {
      const lat1 = 39.9042;
      const lng1 = 116.4074;
      
      const targetDist = 1;
      const deltaLat = targetDist / 111;
      const lat2 = lat1 + deltaLat;

      createTestWish({
        content: '正好1公里',
        location: { lat: lat2, lng: lng1 }
      });

      const res = await request(app)
        .get('/api/wishes')
        .query({
          lat: lat1,
          lng: lng1,
          maxDistance: 1
        });
      
      expect(res.body.length).toBeGreaterThanOrEqual(1);
    });

    test('大量心愿时筛选性能正常', async () => {
      for (let i = 0; i < 100; i++) {
        createTestWish({
          content: `心愿${i}`,
          category: WISH_CATEGORIES[i % WISH_CATEGORIES.length].id,
          location: {
            lat: 39.9 + Math.random() * 0.2,
            lng: 116.4 + Math.random() * 0.2
          }
        });
      }

      const startTime = Date.now();
      const res = await request(app)
        .get('/api/wishes')
        .query({
          category: 'help',
          lat: 39.9042,
          lng: 116.4074,
          maxDistance: 10
        });
      const endTime = Date.now();

      expect(res.status).toBe(200);
      expect(endTime - startTime).toBeLessThan(1000);
    });
  });
});

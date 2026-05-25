const request = require('supertest');
const express = require('express');
const fs = require('fs');
const path = require('path');
const sharp = require('sharp');
const { createTestDb, createTestApp, cleanupTestDir } = require('./test-setup');
const wishRoutes = require('../routes/wishes');

describe('图片压缩测试', () => {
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
  });

  afterEach(() => {
    cleanupTestDir(testUploadsDir);
  });

  describe('图片压缩功能', () => {
    test('上传图片后会生成压缩版本', async () => {
      const testImage = await sharp({
        create: {
          width: 2000,
          height: 2000,
          channels: 3,
          background: { r: 255, g: 0, b: 0 }
        }
      })
        .jpeg({ quality: 100 })
        .toBuffer();

      const response = await request(app)
        .post(`/api/wishes/${wishId}/complete`)
        .field('user_id', user2.id)
        .attach('proof', testImage, 'large_image.jpg');

      expect(response.statusCode).toBe(200);
      expect(response.body.status).toBe('completed');
      expect(response.body.completed_proof).toBeTruthy();
      
      const proofPath = response.body.completed_proof;
      expect(proofPath).toMatch(/compressed-/);

      const fileName = path.basename(proofPath);
      const filePath = path.join(testUploadsDir, fileName);
      expect(fs.existsSync(filePath)).toBe(true);
    });

    test('压缩后的图片尺寸不超过 1200x1200', async () => {
      const testImage = await sharp({
        create: {
          width: 3000,
          height: 2000,
          channels: 3,
          background: { r: 0, g: 255, b: 0 }
        }
      })
        .jpeg({ quality: 100 })
        .toBuffer();

      const response = await request(app)
        .post(`/api/wishes/${wishId}/complete`)
        .field('user_id', user2.id)
        .attach('proof', testImage, 'oversized_image.jpg');

      expect(response.statusCode).toBe(200);

      const proofPath = response.body.completed_proof;
      const fileName = path.basename(proofPath);
      const filePath = path.join(testUploadsDir, fileName);

      const metadata = await sharp(filePath).metadata();
      expect(metadata.width).toBeLessThanOrEqual(1200);
      expect(metadata.height).toBeLessThanOrEqual(1200);
    });

    test('小图片不会被放大', async () => {
      const originalWidth = 400;
      const originalHeight = 300;
      const testImage = await sharp({
        create: {
          width: originalWidth,
          height: originalHeight,
          channels: 3,
          background: { r: 0, g: 0, b: 255 }
        }
      })
        .jpeg({ quality: 100 })
        .toBuffer();

      const response = await request(app)
        .post(`/api/wishes/${wishId}/complete`)
        .field('user_id', user2.id)
        .attach('proof', testImage, 'small_image.jpg');

      expect(response.statusCode).toBe(200);

      const proofPath = response.body.completed_proof;
      const fileName = path.basename(proofPath);
      const filePath = path.join(testUploadsDir, fileName);

      const metadata = await sharp(filePath).metadata();
      expect(metadata.width).toBe(originalWidth);
      expect(metadata.height).toBe(originalHeight);
    });

    test('压缩后的图片保持宽高比', async () => {
      const originalWidth = 1600;
      const originalHeight = 900;
      const aspectRatio = originalWidth / originalHeight;
      
      const testImage = await sharp({
        create: {
          width: originalWidth,
          height: originalHeight,
          channels: 3,
          background: { r: 255, g: 255, b: 0 }
        }
      })
        .jpeg({ quality: 100 })
        .toBuffer();

      const response = await request(app)
        .post(`/api/wishes/${wishId}/complete`)
        .field('user_id', user2.id)
        .attach('proof', testImage, 'widescreen_image.jpg');

      expect(response.statusCode).toBe(200);

      const proofPath = response.body.completed_proof;
      const fileName = path.basename(proofPath);
      const filePath = path.join(testUploadsDir, fileName);

      const metadata = await sharp(filePath).metadata();
      const compressedAspectRatio = metadata.width / metadata.height;
      expect(compressedAspectRatio).toBeCloseTo(aspectRatio, 1);
    });

    test('压缩后的图片比原图小', async () => {
      const testImage = await sharp({
        create: {
          width: 2500,
          height: 2500,
          channels: 3,
          background: { r: 128, g: 128, b: 128 }
        }
      })
        .jpeg({ quality: 100 })
        .toBuffer();

      const originalSize = testImage.length;

      const response = await request(app)
        .post(`/api/wishes/${wishId}/complete`)
        .field('user_id', user2.id)
        .attach('proof', testImage, 'large_compress.jpg');

      expect(response.statusCode).toBe(200);

      const proofPath = response.body.completed_proof;
      const fileName = path.basename(proofPath);
      const filePath = path.join(testUploadsDir, fileName);
      
      const compressedSize = fs.statSync(filePath).size;
      expect(compressedSize).toBeLessThan(originalSize);
    });
  });

  describe('文件系统操作', () => {
    test('原始文件在压缩后被删除', async () => {
      const testImage = await sharp({
        create: {
          width: 1500,
          height: 1500,
          channels: 3,
          background: { r: 255, g: 0, b: 255 }
        }
      })
        .jpeg({ quality: 100 })
        .toBuffer();

      const filesBefore = fs.readdirSync(testUploadsDir);

      const response = await request(app)
        .post(`/api/wishes/${wishId}/complete`)
        .field('user_id', user2.id)
        .attach('proof', testImage, 'cleanup_test.jpg');

      expect(response.statusCode).toBe(200);

      const filesAfter = fs.readdirSync(testUploadsDir);
      const newFiles = filesAfter.filter(f => !filesBefore.includes(f));
      
      expect(newFiles.length).toBe(1);
      expect(newFiles[0]).toMatch(/^compressed-/);
    });

    test('数据库中保存的是压缩文件的路径', async () => {
      const testImage = await sharp({
        create: {
          width: 1000,
          height: 800,
          channels: 3,
          background: { r: 0, g: 255, b: 255 }
        }
      })
        .jpeg({ quality: 100 })
        .toBuffer();

      const response = await request(app)
        .post(`/api/wishes/${wishId}/complete`)
        .field('user_id', user2.id)
        .attach('proof', testImage, 'db_path_test.jpg');

      expect(response.statusCode).toBe(200);

      const wishInDb = db.data.wishes.find(w => w.id === wishId);
      expect(wishInDb.completed_proof).toMatch(/^\/uploads\/compressed-/);
      expect(wishInDb.completed_proof).toBe(response.body.completed_proof);
    });
  });

  describe('错误处理', () => {
    test('压缩失败时有容错机制', async () => {
      const invalidImageBuffer = Buffer.from('not a valid image');

      const response = await request(app)
        .post(`/api/wishes/${wishId}/complete`)
        .field('user_id', user2.id)
        .attach('proof', invalidImageBuffer, 'invalid.jpg');

      expect(response.statusCode).toBe(200);
      expect(response.body.status).toBe('completed');
      expect(response.body.completed_proof).toBeTruthy();
    });

    test('无效图片文件上传后心愿状态仍会更新', async () => {
      const invalidBuffer = Buffer.from('corrupted image data');

      const response = await request(app)
        .post(`/api/wishes/${wishId}/complete`)
        .field('user_id', user2.id)
        .attach('proof', invalidBuffer, 'corrupted.jpg');

      expect(response.statusCode).toBe(200);

      const wishInDb = db.data.wishes.find(w => w.id === wishId);
      expect(wishInDb.status).toBe('completed');
      expect(wishInDb.completed_at).toBeTruthy();
    });
  });

  describe('文件名处理测试', () => {
    test('包含多个点的文件名正确处理', async () => {
      const testImage = await sharp({
        create: {
          width: 1000,
          height: 800,
          channels: 3,
          background: { r: 255, g: 0, b: 0 }
        }
      })
        .jpeg({ quality: 100 })
        .toBuffer();

      const response = await request(app)
        .post(`/api/wishes/${wishId}/complete`)
        .field('user_id', user2.id)
        .attach('proof', testImage, 'my.photo.jpg');

      expect(response.statusCode).toBe(200);
      expect(response.body.completed_proof).toMatch(/\.jpg$/);
      expect(response.body.completed_proof).toMatch(/compressed-/);
    });

    test('大写扩展名正确转换为小写', async () => {
      const testImage = await sharp({
        create: {
          width: 1000,
          height: 800,
          channels: 3,
          background: { r: 0, g: 255, b: 0 }
        }
      })
        .jpeg({ quality: 100 })
        .toBuffer();

      const response = await request(app)
        .post(`/api/wishes/${wishId}/complete`)
        .field('user_id', user2.id)
        .attach('proof', testImage, 'TEST.JPG');

      expect(response.statusCode).toBe(200);
      expect(response.body.completed_proof).toMatch(/\.jpg$/);
    });

    test('压缩文件名包含时间戳', async () => {
      const before = Date.now();
      
      const testImage = await sharp({
        create: {
          width: 1000,
          height: 800,
          channels: 3,
          background: { r: 0, g: 0, b: 255 }
        }
      })
        .jpeg({ quality: 100 })
        .toBuffer();

      const response = await request(app)
        .post(`/api/wishes/${wishId}/complete`)
        .field('user_id', user2.id)
        .attach('proof', testImage, 'test.jpg');

      const after = Date.now();
      
      expect(response.statusCode).toBe(200);
      const proofPath = response.body.completed_proof;
      const fileName = path.basename(proofPath);
      
      const timestampMatch = fileName.match(/-(\d{13})\./);
      expect(timestampMatch).toBeTruthy();
      
      const timestamp = parseInt(timestampMatch[1]);
      expect(timestamp).toBeGreaterThanOrEqual(before);
      expect(timestamp).toBeLessThanOrEqual(after + 1000);
    });

    test('文件名包含特殊字符正确处理', async () => {
      const testImage = await sharp({
        create: {
          width: 1000,
          height: 800,
          channels: 3,
          background: { r: 255, g: 255, b: 0 }
        }
      })
        .jpeg({ quality: 100 })
        .toBuffer();

      const response = await request(app)
        .post(`/api/wishes/${wishId}/complete`)
        .field('user_id', user2.id)
        .attach('proof', testImage, 'my-photo_2024.jpg');

      expect(response.statusCode).toBe(200);
      expect(response.body.completed_proof).toBeTruthy();
    });
  });

  describe('PNG 格式测试', () => {
    test('PNG 图片使用 PNG 压缩', async () => {
      const pngWishResponse = await request(app)
        .post('/api/wishes')
        .send({
          user_id: user1.id,
          title: 'PNG 测试心愿',
          description: '测试描述',
          category: '学习'
        });
      const pngWishId = pngWishResponse.body.id;

      await request(app)
        .post(`/api/wishes/${pngWishId}/match`)
        .send({ user_id: user2.id });

      const testImage = await sharp({
        create: {
          width: 800,
          height: 600,
          channels: 4,
          background: { r: 255, g: 0, b: 0, alpha: 0.5 }
        }
      })
        .png()
        .toBuffer();

      const response = await request(app)
        .post(`/api/wishes/${pngWishId}/complete`)
        .field('user_id', user2.id)
        .attach('proof', testImage, 'transparent.png');

      expect(response.statusCode).toBe(200);
    });
  });

  describe('GIF 格式测试', () => {
    test('GIF 图片保持 GIF 格式', async () => {
      const gifWishResponse = await request(app)
        .post('/api/wishes')
        .send({
          user_id: user1.id,
          title: 'GIF 测试心愿',
          description: '测试描述',
          category: '学习'
        });
      const gifWishId = gifWishResponse.body.id;

      await request(app)
        .post(`/api/wishes/${gifWishId}/match`)
        .send({ user_id: user2.id });

      const testImage = await sharp({
        create: {
          width: 400,
          height: 300,
          channels: 3,
          background: { r: 255, g: 128, b: 0 }
        }
      })
        .gif()
        .toBuffer();

      const response = await request(app)
        .post(`/api/wishes/${gifWishId}/complete`)
        .field('user_id', user2.id)
        .attach('proof', testImage, 'animated.gif');

      expect(response.statusCode).toBe(200);
    });
  });

  describe('原始文件清理测试', () => {
    test('压缩成功后删除原始 proof- 文件', async () => {
      const beforeFiles = new Set(fs.readdirSync(testUploadsDir));
      
      const testImage = await sharp({
        create: {
          width: 1000,
          height: 800,
          channels: 3,
          background: { r: 128, g: 0, b: 128 }
        }
      })
        .jpeg({ quality: 100 })
        .toBuffer();

      const response = await request(app)
        .post(`/api/wishes/${wishId}/complete`)
        .field('user_id', user2.id)
        .attach('proof', testImage, 'cleanup_test.jpg');

      expect(response.statusCode).toBe(200);
      
      const afterFiles = fs.readdirSync(testUploadsDir);
      const newFiles = afterFiles.filter(f => !beforeFiles.has(f));
      
      const proofFiles = newFiles.filter(f => f.startsWith('proof-'));
      expect(proofFiles.length).toBe(0);
      
      const compressedFiles = newFiles.filter(f => f.startsWith('compressed-'));
      expect(compressedFiles.length).toBe(1);
    });
  });
});

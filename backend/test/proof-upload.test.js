const request = require('supertest');
const express = require('express');
const fs = require('fs');
const path = require('path');
const { createTestDb, createTestApp, cleanupTestDir } = require('./test-setup');
const wishRoutes = require('../routes/wishes');

describe('凭证上传测试', () => {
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

  describe('正常上传测试', () => {
    test('可以正常上传 JPG 格式图片作为凭证', async () => {
      const jpgBuffer = Buffer.from([
        0xFF, 0xD8, 0xFF, 0xE0, 0x00, 0x10, 0x4A, 0x46, 0x49, 0x46,
        0x00, 0x01, 0x01, 0x00, 0x00, 0x01, 0x00, 0x01, 0x00, 0x00,
        0xFF, 0xD9
      ]);

      const response = await request(app)
        .post(`/api/wishes/${wishId}/complete`)
        .field('user_id', user2.id)
        .attach('proof', jpgBuffer, 'test.jpg');

      expect(response.statusCode).toBe(200);
      expect(response.body.status).toBe('completed');
      expect(response.body.completed_proof).toBeTruthy();
      expect(response.body.completed_proof).toMatch(/^\/uploads\/proof-/);
      expect(response.body.completed_proof).toMatch(/\.jpg$/);
    });

    test('可以正常上传 PNG 格式图片作为凭证', async () => {
      const pngBuffer = Buffer.from([
        0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A,
        0x00, 0x00, 0x00, 0x0D, 0x49, 0x48, 0x44, 0x52,
        0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01,
        0x08, 0x06, 0x00, 0x00, 0x00, 0x1F, 0x15, 0xC4,
        0x89, 0x00, 0x00, 0x00, 0x00, 0x49, 0x45, 0x4E,
        0x44, 0xAE, 0x42, 0x60, 0x82
      ]);

      const response = await request(app)
        .post(`/api/wishes/${wishId}/complete`)
        .field('user_id', user2.id)
        .attach('proof', pngBuffer, 'test.png');

      expect(response.statusCode).toBe(200);
      expect(response.body.status).toBe('completed');
      expect(response.body.completed_proof).toMatch(/\.png$/);
    });

    test('可以正常上传 JPEG 格式图片作为凭证', async () => {
      const jpegBuffer = Buffer.from([
        0xFF, 0xD8, 0xFF, 0xE0, 0x00, 0x10, 0x4A, 0x46, 0x49, 0x46
      ]);

      const response = await request(app)
        .post(`/api/wishes/${wishId}/complete`)
        .field('user_id', user2.id)
        .attach('proof', jpegBuffer, 'test.jpeg');

      expect(response.statusCode).toBe(200);
      expect(response.body.completed_proof).toMatch(/\.jpeg$/);
    });

    test('可以正常上传 GIF 格式图片作为凭证', async () => {
      const gifBuffer = Buffer.from('GIF89a');

      const response = await request(app)
        .post(`/api/wishes/${wishId}/complete`)
        .field('user_id', user2.id)
        .attach('proof', gifBuffer, 'test.gif');

      expect(response.statusCode).toBe(200);
      expect(response.body.completed_proof).toMatch(/\.gif$/);
    });

    test('上传后文件实际保存在上传目录', async () => {
      const jpgBuffer = Buffer.from([
        0xFF, 0xD8, 0xFF, 0xE0, 0x00, 0x10, 0x4A, 0x46, 0x49, 0x46
      ]);

      const response = await request(app)
        .post(`/api/wishes/${wishId}/complete`)
        .field('user_id', user2.id)
        .attach('proof', jpgBuffer, 'test.jpg');

      const proofPath = response.body.completed_proof;
      const fileName = path.basename(proofPath);
      const filePath = path.join(testUploadsDir, fileName);

      expect(fs.existsSync(filePath)).toBe(true);
      const fileContent = fs.readFileSync(filePath);
      expect(fileContent.equals(jpgBuffer)).toBe(true);
    });

    test('每次上传生成唯一文件名', async () => {
      const jpgBuffer = Buffer.from([
        0xFF, 0xD8, 0xFF, 0xE0, 0x00, 0x10, 0x4A, 0x46, 0x49, 0x46
      ]);

      const response1 = await request(app)
        .post(`/api/wishes/${wishId}/complete`)
        .field('user_id', user2.id)
        .attach('proof', jpgBuffer, 'test.jpg');

      const wish2Response = await request(app)
        .post('/api/wishes')
        .send({
          user_id: user1.id,
          title: '第二个测试心愿',
          description: '测试描述',
          category: '学习'
        });
      const wish2Id = wish2Response.body.id;

      await request(app)
        .post(`/api/wishes/${wish2Id}/match`)
        .send({ user_id: user2.id });

      const response2 = await request(app)
        .post(`/api/wishes/${wish2Id}/complete`)
        .field('user_id', user2.id)
        .attach('proof', jpgBuffer, 'test.jpg');

      expect(response1.body.completed_proof).not.toBe(response2.body.completed_proof);
    });
  });

  describe('文件类型验证测试', () => {
    test('不允许上传 PDF 文件', async () => {
      const pdfBuffer = Buffer.from('%PDF-1.4');

      const response = await request(app)
        .post(`/api/wishes/${wishId}/complete`)
        .field('user_id', user2.id)
        .attach('proof', pdfBuffer, 'test.pdf');

      expect(response.statusCode).toBe(500);
    });

    test('不允许上传 TXT 文件', async () => {
      const txtBuffer = Buffer.from('This is a text file');

      const response = await request(app)
        .post(`/api/wishes/${wishId}/complete`)
        .field('user_id', user2.id)
        .attach('proof', txtBuffer, 'test.txt');

      expect(response.statusCode).toBe(500);
    });

    test('不允许上传 EXE 文件', async () => {
      const exeBuffer = Buffer.from('MZ');

      const response = await request(app)
        .post(`/api/wishes/${wishId}/complete`)
        .field('user_id', user2.id)
        .attach('proof', exeBuffer, 'test.exe');

      expect(response.statusCode).toBe(500);
    });

    test('不允许上传 ZIP 文件', async () => {
      const zipBuffer = Buffer.from('PK');

      const response = await request(app)
        .post(`/api/wishes/${wishId}/complete`)
        .field('user_id', user2.id)
        .attach('proof', zipBuffer, 'test.zip');

      expect(response.statusCode).toBe(500);
    });

    test('不允许上传无扩展名文件', async () => {
      const buffer = Buffer.from('some content');

      const response = await request(app)
        .post(`/api/wishes/${wishId}/complete`)
        .field('user_id', user2.id)
        .attach('proof', buffer, 'testfile');

      expect(response.statusCode).toBe(500);
    });

    test('不允许上传错误扩展名的图片文件', async () => {
      const jpgBuffer = Buffer.from([
        0xFF, 0xD8, 0xFF, 0xE0, 0x00, 0x10, 0x4A, 0x46, 0x49, 0x46
      ]);

      const response = await request(app)
        .post(`/api/wishes/${wishId}/complete`)
        .field('user_id', user2.id)
        .attach('proof', jpgBuffer, 'test.jpg.exe');

      expect(response.statusCode).toBe(500);
    });
  });

  describe('必需字段验证测试', () => {
    test('缺少 user_id 时返回错误', async () => {
      const jpgBuffer = Buffer.from([
        0xFF, 0xD8, 0xFF, 0xE0, 0x00, 0x10, 0x4A, 0x46, 0x49, 0x46
      ]);

      const response = await request(app)
        .post(`/api/wishes/${wishId}/complete`)
        .attach('proof', jpgBuffer, 'test.jpg');

      expect(response.statusCode).toBe(400);
      expect(response.body.error).toBe('缺少用户ID');
    });

    test('缺少凭证文件时返回错误', async () => {
      const response = await request(app)
        .post(`/api/wishes/${wishId}/complete`)
        .field('user_id', user2.id);

      expect(response.statusCode).toBe(400);
      expect(response.body.error).toBe('请上传完成凭证');
    });

    test('缺少 user_id 和凭证文件时返回缺少用户ID错误', async () => {
      const response = await request(app)
        .post(`/api/wishes/${wishId}/complete`);

      expect(response.statusCode).toBe(400);
    });
  });

  describe('权限验证测试', () => {
    test('只有认领者可以上传凭证标记完成', async () => {
      const jpgBuffer = Buffer.from([
        0xFF, 0xD8, 0xFF, 0xE0, 0x00, 0x10, 0x4A, 0x46, 0x49, 0x46
      ]);

      const response = await request(app)
        .post(`/api/wishes/${wishId}/complete`)
        .field('user_id', user1.id)
        .attach('proof', jpgBuffer, 'test.jpg');

      expect(response.statusCode).toBe(403);
      expect(response.body.error).toBe('只有认领者可以标记完成');
    });

    test('无关用户不能上传凭证', async () => {
      const user3 = db.createUser();
      const jpgBuffer = Buffer.from([
        0xFF, 0xD8, 0xFF, 0xE0, 0x00, 0x10, 0x4A, 0x46, 0x49, 0x46
      ]);

      const response = await request(app)
        .post(`/api/wishes/${wishId}/complete`)
        .field('user_id', user3.id)
        .attach('proof', jpgBuffer, 'test.jpg');

      expect(response.statusCode).toBe(403);
      expect(response.body.error).toBe('只有认领者可以标记完成');
    });
  });

  describe('状态验证测试', () => {
    test('open 状态的心愿不能上传凭证', async () => {
      const wish2Response = await request(app)
        .post('/api/wishes')
        .send({
          user_id: user1.id,
          title: '未认领的心愿',
          description: '测试描述',
          category: '学习'
        });
      const wish2Id = wish2Response.body.id;

      const jpgBuffer = Buffer.from([
        0xFF, 0xD8, 0xFF, 0xE0, 0x00, 0x10, 0x4A, 0x46, 0x49, 0x46
      ]);

      const response = await request(app)
        .post(`/api/wishes/${wish2Id}/complete`)
        .field('user_id', user2.id)
        .attach('proof', jpgBuffer, 'test.jpg');

      expect(response.statusCode).toBe(400);
      expect(response.body.error).toBe('该心愿状态不允许标记完成');
    });

    test('completed 状态的心愿不能再次上传凭证', async () => {
      const jpgBuffer = Buffer.from([
        0xFF, 0xD8, 0xFF, 0xE0, 0x00, 0x10, 0x4A, 0x46, 0x49, 0x46
      ]);

      await request(app)
        .post(`/api/wishes/${wishId}/complete`)
        .field('user_id', user2.id)
        .attach('proof', jpgBuffer, 'test.jpg');

      const response = await request(app)
        .post(`/api/wishes/${wishId}/complete`)
        .field('user_id', user2.id)
        .attach('proof', jpgBuffer, 'test2.jpg');

      expect(response.statusCode).toBe(400);
      expect(response.body.error).toBe('该心愿状态不允许标记完成');
    });
  });

  describe('文件大小验证测试', () => {
    test('超过 5MB 的文件会被拒绝', async () => {
      const largeBuffer = Buffer.alloc(6 * 1024 * 1024);
      largeBuffer[0] = 0xFF;
      largeBuffer[1] = 0xD8;
      largeBuffer[2] = 0xFF;

      const response = await request(app)
        .post(`/api/wishes/${wishId}/complete`)
        .field('user_id', user2.id)
        .attach('proof', largeBuffer, 'large.jpg');

      expect(response.statusCode).toBe(500);
    });
  });

  describe('文件命名测试', () => {
    test('上传文件使用 proof- 前缀', async () => {
      const jpgBuffer = Buffer.from([
        0xFF, 0xD8, 0xFF, 0xE0, 0x00, 0x10, 0x4A, 0x46, 0x49, 0x46
      ]);

      const response = await request(app)
        .post(`/api/wishes/${wishId}/complete`)
        .field('user_id', user2.id)
        .attach('proof', jpgBuffer, 'my_photo.jpg');

      expect(response.body.completed_proof).toMatch(/^\/uploads\/proof-/);
    });

    test('保留原始文件扩展名', async () => {
      const jpgBuffer = Buffer.from([
        0xFF, 0xD8, 0xFF, 0xE0, 0x00, 0x10, 0x4A, 0x46, 0x49, 0x46
      ]);

      const response = await request(app)
        .post(`/api/wishes/${wishId}/complete`)
        .field('user_id', user2.id)
        .attach('proof', jpgBuffer, 'MYPHOTO.JPG');

      expect(response.body.completed_proof).toMatch(/\.jpg$/);
    });
  });

  describe('边界情况测试', () => {
    test('不存在的心愿上传凭证返回 404', async () => {
      const jpgBuffer = Buffer.from([
        0xFF, 0xD8, 0xFF, 0xE0, 0x00, 0x10, 0x4A, 0x46, 0x49, 0x46
      ]);

      const response = await request(app)
        .post('/api/wishes/99999/complete')
        .field('user_id', user2.id)
        .attach('proof', jpgBuffer, 'test.jpg');

      expect(response.statusCode).toBe(404);
      expect(response.body.error).toBe('心愿不存在');
    });

    test('数据库中的 completed_proof 字段正确保存', async () => {
      const jpgBuffer = Buffer.from([
        0xFF, 0xD8, 0xFF, 0xE0, 0x00, 0x10, 0x4A, 0x46, 0x49, 0x46
      ]);

      const response = await request(app)
        .post(`/api/wishes/${wishId}/complete`)
        .field('user_id', user2.id)
        .attach('proof', jpgBuffer, 'test.jpg');

      const wishInDb = db.data.wishes.find(w => w.id === wishId);
      expect(wishInDb.completed_proof).toBe(response.body.completed_proof);
      expect(wishInDb.completed_at).toBeTruthy();
    });

    test('上传凭证后 updated_at 字段更新', async () => {
      const wishBefore = db.data.wishes.find(w => w.id === wishId);
      const updatedAtBefore = wishBefore.updated_at;

      await new Promise(resolve => setTimeout(resolve, 10));

      const jpgBuffer = Buffer.from([
        0xFF, 0xD8, 0xFF, 0xE0, 0x00, 0x10, 0x4A, 0x46, 0x49, 0x46
      ]);

      await request(app)
        .post(`/api/wishes/${wishId}/complete`)
        .field('user_id', user2.id)
        .attach('proof', jpgBuffer, 'test.jpg');

      const wishAfter = db.data.wishes.find(w => w.id === wishId);
      expect(wishAfter.updated_at).not.toBe(updatedAtBefore);
    });
  });
});

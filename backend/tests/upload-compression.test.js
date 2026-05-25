const request = require('supertest');
const fs = require('fs');
const path = require('path');
const sharp = require('sharp');
const { 
  app, 
  createTestWish,
  uploadsDir,
  wishes
} = require('../server');

describe('凭证上传与图片压缩测试', () => {
  beforeAll(() => {
    if (!fs.existsSync(uploadsDir)) {
      fs.mkdirSync(uploadsDir, { recursive: true });
    }
  });

  afterAll(() => {
    const files = fs.readdirSync(uploadsDir);
    files.forEach(file => {
      const filePath = path.join(uploadsDir, file);
      if (fs.existsSync(filePath)) {
        fs.unlinkSync(filePath);
      }
    });
  });

  describe('1. 文件上传基础功能测试', () => {
    test('上传凭证成功后返回图片路径', async () => {
      const wish = createTestWish({
        status: 'claimed',
        claimedBy: '测试用户'
      });

      const imageBuffer = await sharp({
        create: {
          width: 800,
          height: 600,
          channels: 3,
          background: { r: 255, g: 0, b: 0 }
        }
      }).jpeg().toBuffer();

      const res = await request(app)
        .put(`/api/wishes/${wish.id}/complete`)
        .attach('proof', imageBuffer, 'test-image.jpg');

      expect(res.status).toBe(200);
      expect(res.body.proofImage).toBeDefined();
      expect(res.body.proofImage).toContain('/uploads/');
    });

    test('上传凭证后心愿状态变为 completed', async () => {
      const wish = createTestWish({
        status: 'claimed',
        claimedBy: '测试用户'
      });

      const imageBuffer = await sharp({
        create: { width: 400, height: 300, channels: 3, background: { r: 0, g: 255, b: 0 } }
      }).jpeg().toBuffer();

      await request(app)
        .put(`/api/wishes/${wish.id}/complete`)
        .attach('proof', imageBuffer, 'test.jpg');

      const updatedWish = wishes.find(w => w.id === wish.id);
      expect(updatedWish.status).toBe('completed');
      expect(updatedWish.completedAt).toBeDefined();
      expect(updatedWish.reviewDeadline).toBeDefined();
    });

    test('文件实际保存到 uploads 目录', async () => {
      const wish = createTestWish({
        status: 'claimed',
        claimedBy: '测试用户'
      });

      const imageBuffer = await sharp({
        create: { width: 200, height: 200, channels: 3, background: { r: 0, g: 0, b: 255 } }
      }).jpeg().toBuffer();

      const res = await request(app)
        .put(`/api/wishes/${wish.id}/complete`)
        .attach('proof', imageBuffer, 'saved-test.jpg');

      const fileName = path.basename(res.body.proofImage);
      const filePath = path.join(uploadsDir, fileName);
      
      expect(fs.existsSync(filePath)).toBe(true);
      
      const fileStats = fs.statSync(filePath);
      expect(fileStats.size).toBeGreaterThan(0);
    });
  });

  describe('2. 图片压缩功能测试', () => {
    test('大图片上传后被压缩', async () => {
      const wish = createTestWish({
        status: 'claimed',
        claimedBy: '测试用户'
      });

      const originalImage = await sharp({
        create: {
          width: 3000,
          height: 2000,
          channels: 3,
          background: { r: 255, g: 100, b: 50 }
        }
      }).jpeg({ quality: 100 }).toBuffer();

      const originalSize = originalImage.length;

      const res = await request(app)
        .put(`/api/wishes/${wish.id}/complete`)
        .attach('proof', originalImage, 'large-image.jpg');

      const fileName = path.basename(res.body.proofImage);
      const filePath = path.join(uploadsDir, fileName);
      const compressedSize = fs.statSync(filePath).size;

      expect(compressedSize).toBeLessThan(originalSize);
    });

    test('超大图片尺寸被限制在1920x1080以内', async () => {
      const wish = createTestWish({
        status: 'claimed',
        claimedBy: '测试用户'
      });

      const originalImage = await sharp({
        create: {
          width: 4000,
          height: 3000,
          channels: 3,
          background: { r: 100, g: 200, b: 150 }
        }
      }).jpeg({ quality: 100 }).toBuffer();

      const res = await request(app)
        .put(`/api/wishes/${wish.id}/complete`)
        .attach('proof', originalImage, 'huge-image.jpg');

      const fileName = path.basename(res.body.proofImage);
      const filePath = path.join(uploadsDir, fileName);

      const metadata = await sharp(filePath).metadata();
      
      expect(metadata.width).toBeLessThanOrEqual(1920);
      expect(metadata.height).toBeLessThanOrEqual(1080);
    });

    test('压缩文件名包含 compressed 前缀', async () => {
      const wish = createTestWish({
        status: 'claimed',
        claimedBy: '测试用户'
      });

      const imageBuffer = await sharp({
        create: { width: 1000, height: 800, channels: 3, background: { r: 255, g: 255, b: 0 } }
      }).jpeg().toBuffer();

      const res = await request(app)
        .put(`/api/wishes/${wish.id}/complete`)
        .attach('proof', imageBuffer, 'prefix-test.jpg');

      const fileName = path.basename(res.body.proofImage);
      expect(fileName).toContain('compressed-');
    });

    test('PNG图片也能正常压缩', async () => {
      const wish = createTestWish({
        status: 'claimed',
        claimedBy: '测试用户'
      });

      const pngImage = await sharp({
        create: { width: 1500, height: 1200, channels: 4, background: { r: 255, g: 0, b: 0, alpha: 0.5 } }
      }).png().toBuffer();

      const res = await request(app)
        .put(`/api/wishes/${wish.id}/complete`)
        .attach('proof', pngImage, 'test-image.png');

      expect(res.status).toBe(200);
      expect(res.body.proofImage).toBeDefined();
    });
  });

  describe('3. 文件类型校验测试', () => {
    test('只允许上传图片文件', async () => {
      const wish = createTestWish({
        status: 'claimed',
        claimedBy: '测试用户'
      });

      const textBuffer = Buffer.from('这不是图片');

      const res = await request(app)
        .put(`/api/wishes/${wish.id}/complete`)
        .attach('proof', textBuffer, 'not-an-image.txt');

      expect(res.status).toBeGreaterThanOrEqual(400);
    });

    test('PDF文件上传被拒绝', async () => {
      const wish = createTestWish({
        status: 'claimed',
        claimedBy: '测试用户'
      });

      const fakePdf = Buffer.from('%PDF-1.4 fake pdf content');

      const res = await request(app)
        .put(`/api/wishes/${wish.id}/complete`)
        .attach('proof', fakePdf, 'document.pdf');

      expect(res.status).toBeGreaterThanOrEqual(400);
    });

    test('GIF图片可以上传', async () => {
      const wish = createTestWish({
        status: 'claimed',
        claimedBy: '测试用户'
      });

      const gifBuffer = Buffer.from('GIF89a fake gif header content');

      const res = await request(app)
        .put(`/api/wishes/${wish.id}/complete`)
        .attach('proof', gifBuffer, 'animation.gif');

      expect(res.status).toBe(200);
    });
  });

  describe('4. 上传边界条件测试', () => {
    test('不上传凭证也可以完成心愿（可选）', async () => {
      const wish = createTestWish({
        status: 'claimed',
        claimedBy: '测试用户'
      });

      const res = await request(app)
        .put(`/api/wishes/${wish.id}/complete`);

      expect(res.status).toBe(200);
      expect(res.body.status).toBe('completed');
    });

    test('只有 claimed 状态可以上传凭证', async () => {
      const pendingWish = createTestWish({ status: 'pending' });

      const imageBuffer = await sharp({
        create: { width: 100, height: 100, channels: 3, background: { r: 255, g: 0, b: 0 } }
      }).jpeg().toBuffer();

      const res = await request(app)
        .put(`/api/wishes/${pendingWish.id}/complete`)
        .attach('proof', imageBuffer, 'test.jpg');

      expect(res.status).toBe(400);
    });

    test('已完成的心不能重复上传凭证', async () => {
      const wish = createTestWish({
        status: 'completed',
        claimedBy: '测试用户'
      });

      const imageBuffer = await sharp({
        create: { width: 100, height: 100, channels: 3, background: { r: 0, g: 255, b: 0 } }
      }).jpeg().toBuffer();

      const res = await request(app)
        .put(`/api/wishes/${wish.id}/complete`)
        .attach('proof', imageBuffer, 'reupload.jpg');

      expect(res.status).toBe(400);
    });
  });

  describe('5. 图片访问测试', () => {
    test('上传的图片可以通过静态服务访问', async () => {
      const wish = createTestWish({
        status: 'claimed',
        claimedBy: '测试用户'
      });

      const imageBuffer = await sharp({
        create: { width: 200, height: 200, channels: 3, background: { r: 0, g: 0, b: 255 } }
      }).jpeg().toBuffer();

      const uploadRes = await request(app)
        .put(`/api/wishes/${wish.id}/complete`)
        .attach('proof', imageBuffer, 'access-test.jpg');

      const imagePath = uploadRes.body.proofImage;
      const accessPath = imagePath.replace('/uploads/', '');

      const res = await request(app)
        .get(`/uploads/${accessPath}`);

      expect(res.status).toBe(200);
      expect(res.body.length).toBeGreaterThan(0);
    });
  });

  describe('6. 错误处理测试', () => {
    test('损坏的图片文件上传处理', async () => {
      const wish = createTestWish({
        status: 'claimed',
        claimedBy: '测试用户'
      });

      const corruptedImage = Buffer.from('not a valid jpeg but says jpeg');

      const res = await request(app)
        .put(`/api/wishes/${wish.id}/complete`)
        .attach('proof', corruptedImage, 'corrupted.jpg');

      expect([200, 500]).toContain(res.status);
    });

    test('空文件上传处理', async () => {
      const wish = createTestWish({
        status: 'claimed',
        claimedBy: '测试用户'
      });

      const emptyBuffer = Buffer.from('');

      const res = await request(app)
        .put(`/api/wishes/${wish.id}/complete`)
        .attach('proof', emptyBuffer, 'empty.jpg');

      expect(res.status).toBe(200);
    });
  });
});

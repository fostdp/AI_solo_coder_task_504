const express = require('express');
const cors = require('cors');
const path = require('path');
const fs = require('fs');
const os = require('os');
const { v4: uuidv4 } = require('uuid');
const multer = require('multer');

const ADJECTIVES = ['温柔的', '勇敢的', '快乐的', '温暖的', '闪亮的', '宁静的', '可爱的', '神秘的', '阳光的', '星光的', '梦幻的', '甜蜜的'];
const NOUNS = ['小熊', '星星', '月亮', '太阳', '云朵', '彩虹', '蝴蝶', '精灵', '使者', '旅人', '诗人', '画家'];
const COLORS = ['#FF6B6B', '#4ECDC4', '#45B7D1', '#96CEB4', '#FFEAA7', '#DDA0DD', '#98D8C8', '#F7DC6F', '#BB8FCE', '#85C1E9'];

function generateNickname() {
  const adj = ADJECTIVES[Math.floor(Math.random() * ADJECTIVES.length)];
  const noun = NOUNS[Math.floor(Math.random() * NOUNS.length)];
  const num = Math.floor(Math.random() * 1000);
  return `${adj}${noun}${num}`;
}

function generateColor() {
  return COLORS[Math.floor(Math.random() * COLORS.length)];
}

function createTestDb() {
  const data = {
    users: [],
    wishes: [],
    reviews: [],
    nextWishId: 1,
    nextReviewId: 1
  };

  let dirty = false;

  const db = {
    data,
    get users() { return data.users; },
    get wishes() { return data.wishes; },
    get reviews() { return data.reviews; },
    get nextWishId() { return data.nextWishId; },
    set nextWishId(value) { data.nextWishId = value; },
    get nextReviewId() { return data.nextReviewId; },
    set nextReviewId(value) { data.nextReviewId = value; },
    read: () => Promise.resolve(),
    write: () => {
      dirty = true;
      return Promise.resolve();
    },
    markDirty: () => {
      dirty = true;
    },
    isDirty: () => dirty,
    generateNickname,
    generateColor,
    createUser: () => {
      const userId = uuidv4();
      const user = {
        id: userId,
        nickname: generateNickname(),
        avatar_color: generateColor(),
        created_at: new Date().toISOString()
      };
      data.users.push(user);
      return user;
    },
    createWish: (userId, title, description, category = '学习', status = 'open', createdAt = null) => {
      const wish = {
        id: data.nextWishId++,
        user_id: userId,
        title: title,
        description: description,
        category: category,
        status: status,
        matched_user_id: null,
        completed_proof: null,
        created_at: createdAt || new Date().toISOString(),
        updated_at: new Date().toISOString(),
        completed_at: null
      };
      data.wishes.push(wish);
      return wish;
    }
  };

  return db;
}

function createTestApp(db) {
  const app = express();

  const testUploadsDir = fs.mkdtempSync(path.join(os.tmpdir(), 'wish-wall-test-'));
  
  app.use(cors());
  app.use(express.json());
  app.use('/uploads', express.static(testUploadsDir));

  app.set('db', db);
  app.set('testUploadsDir', testUploadsDir);

  app.use((err, req, res, next) => {
    res.status(500).json({ error: err.message || 'Internal server error' });
  });

  return { app, testUploadsDir };
}

function cleanupTestDir(dir) {
  if (dir && fs.existsSync(dir)) {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

module.exports = {
  createTestDb,
  createTestApp,
  cleanupTestDir,
  generateNickname,
  generateColor
};

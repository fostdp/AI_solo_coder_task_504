const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const sharp = require('sharp');
const { calculateDistance, isValidCoordinates } = require('../utils');
const router = express.Router();

const WISH_EXPIRE_DAYS = 7;

function isWishExpired(wish) {
  const createdDate = new Date(wish.created_at);
  const now = new Date();
  const diffDays = Math.floor((now - createdDate) / (1000 * 60 * 60 * 24));
  return wish.status === 'open' && diffDays >= WISH_EXPIRE_DAYS;
}

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const uploadDir = path.join(__dirname, '..', 'uploads');
    if (!fs.existsSync(uploadDir)) {
      fs.mkdirSync(uploadDir, { recursive: true });
    }
    cb(null, uploadDir);
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    const ext = path.extname(file.originalname);
    cb(null, 'proof-' + uniqueSuffix + ext);
  }
});

const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const allowedTypes = /jpeg|jpg|png|gif|webp/;
    const extname = allowedTypes.test(path.extname(file.originalname).toLowerCase());
    const mimetype = allowedTypes.test(file.mimetype);
    if (extname && mimetype) {
      return cb(null, true);
    }
    cb(new Error('只允许上传图片文件'));
  }
});

function getUser(db, userId) {
  return db.users.find(u => u.id === userId);
}

function getWishWithDetails(db, wishId) {
  const wish = db.wishes.find(w => w.id === parseInt(wishId));
  if (!wish) return null;

  const poster = getUser(db, wish.user_id);
  const fulfiller = wish.matched_user_id ? getUser(db, wish.matched_user_id) : null;

  const reviews = db.reviews
    .filter(r => r.wish_id === parseInt(wishId))
    .map(r => {
      const reviewer = db.users.find(u => u.id === r.reviewer_id);
      return {
        ...r,
        reviewer_name: reviewer?.nickname,
        reviewer_color: reviewer?.avatar_color
      };
    });

  return {
    ...wish,
    is_expired: isWishExpired(wish),
    poster,
    fulfiller,
    reviews
  };
}

router.get('/', async (req, res) => {
  try {
    const db = req.app.get('db');
    const { calculateDistance, isValidCoordinates } = require('../utils');
    
    const { status, userId, category, limit = 20, offset = 0, lat, lon, maxDistance } = req.query;

    let wishes = [...db.wishes];

    if (status) {
      wishes = wishes.filter(w => w.status === status);
    }

    if (userId) {
      wishes = wishes.filter(w => w.user_id === userId || w.matched_user_id === userId);
    } else {
      wishes = wishes.filter(w => !isWishExpired(w));
    }

    if (category && category !== '全部') {
      wishes = wishes.filter(w => w.category === category);
    }

    if (isValidCoordinates(parseFloat(lat), parseFloat(lon))) {
      const userLat = parseFloat(lat);
      const userLon = parseFloat(lon);
      const maxDist = maxDistance != null ? parseFloat(maxDistance) : null;

      wishes = wishes.map(wish => {
        const distance = calculateDistance(userLat, userLon, wish.latitude, wish.longitude);
        return { ...wish, distance };
      });

      if (maxDist != null) {
        wishes = wishes.filter(w => w.distance == null || w.distance <= maxDist);
      }

      wishes.sort((a, b) => {
        if (a.distance == null && b.distance == null) {
          return new Date(b.created_at) - new Date(a.created_at);
        }
        if (a.distance == null) return 1;
        if (b.distance == null) return -1;
        return a.distance - b.distance;
      });
    } else {
      wishes.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
    }

    const total = wishes.length;
    const limitNum = parseInt(limit);
    const offsetNum = parseInt(offset);
    const paginatedWishes = wishes.slice(offsetNum, offsetNum + limitNum);

    const wishesWithDetails = paginatedWishes.map(wish => {
      const poster = getUser(db, wish.user_id);
      return { ...wish, poster, is_expired: isWishExpired(wish) };
    });

    res.json({
      wishes: wishesWithDetails,
      total,
      hasMore: offsetNum + wishesWithDetails.length < total
    });
  } catch (error) {
    console.error('Error in GET /:', error);
    res.status(500).json({ error: error.message || '获取心愿列表失败' });
  }
});

router.get('/stats', async (req, res) => {
  try {
    const db = req.app.get('db');
    
    const total = db.wishes.length;
    const open = db.wishes.filter(w => w.status === 'open' && !isWishExpired(w)).length;
    const completed = db.wishes.filter(w => w.status === 'completed' || w.status === 'closed').length;
    const users = db.users.length;

    res.json({ total, open, completed, users });
  } catch (error) {
    console.error('Error in GET /stats:', error);
    res.status(500).json({ error: error.message || '获取统计数据失败' });
  }
});

router.get('/random', async (req, res) => {
  try {
    const db = req.app.get('db');
    const { excludeUserId } = req.query;

    let openWishes = db.wishes.filter(w => w.status === 'open' && !isWishExpired(w));
    
    if (excludeUserId) {
      openWishes = openWishes.filter(w => w.user_id !== excludeUserId);
    }

    if (openWishes.length === 0) {
      return res.json(null);
    }

    const randomWish = openWishes[Math.floor(Math.random() * openWishes.length)];
    const poster = getUser(db, randomWish.user_id);
    
    res.json({ ...randomWish, poster });
  } catch (error) {
    console.error('Error in GET /random:', error);
    res.status(500).json({ error: error.message || '随机匹配失败' });
  }
});

const CATEGORIES = [
  { id: '学习', name: '学习', icon: '📚', color: '#4ECDC4', description: '学习辅导、技能交流' },
  { id: '生活', name: '生活', icon: '🏠', color: '#FF6B6B', description: '日常帮助、生活琐事' },
  { id: '情感', name: '情感', icon: '❤️', color: '#FF8E8E', description: '倾诉陪伴、情感支持' },
  { id: '技能', name: '技能', icon: '🔧', color: '#45B7D1', description: '技术支持、专业服务' },
  { id: '礼物', name: '礼物', icon: '🎁', color: '#9B59B6', description: '礼物惊喜、祝福问候' },
  { id: '陪伴', name: '陪伴', icon: '🤝', color: '#E67E22', description: '陪伴聊天、线上互动' },
  { id: '代劳', name: '代劳', icon: '🚀', color: '#1ABC9C', description: '代查信息、线上代办' },
  { id: '其他', name: '其他', icon: '✨', color: '#95A5A6', description: '其他类型的心愿' },
];

router.get('/categories', (req, res) => {
  const allCategory = { id: '全部', name: '全部', icon: '🌟', color: '#3498DB', description: '查看所有心愿' };
  res.json([allCategory, ...CATEGORIES]);
});

router.get('/categories/simple', (req, res) => {
  res.json(CATEGORIES.map(c => c.id));
});

router.get('/categories/stats', async (req, res) => {
  try {
    const db = req.app.get('db');
    
    const stats = CATEGORIES.map(cat => {
      const count = db.wishes.filter(w => w.category === cat.id && w.status === 'open' && !isWishExpired(w)).length;
      return {
        ...cat,
        count
      };
    });
    
    const totalOpen = db.wishes.filter(w => w.status === 'open' && !isWishExpired(w)).length;
    
    res.json({
      categories: stats,
      total: totalOpen
    });
  } catch (error) {
    console.error('Error in GET /categories/stats:', error);
    res.status(500).json({ error: error.message || '获取分类统计失败' });
  }
});

router.get('/:id', async (req, res) => {
  try {
    const db = req.app.get('db');
    const wish = getWishWithDetails(db, req.params.id);
    
    if (!wish) {
      return res.status(404).json({ error: '心愿不存在' });
    }

    res.json(wish);
  } catch (error) {
    console.error('Error in GET /:id:', error);
    res.status(500).json({ error: error.message || '获取心愿详情失败' });
  }
});

router.post('/', async (req, res) => {
  try {
    const db = req.app.get('db');
    const { isValidCoordinates } = require('../utils');
    
    const { user_id, title, description, category, latitude, longitude } = req.body;

    if (!user_id || !title || !description) {
      return res.status(400).json({ error: '缺少必要字段' });
    }

    if (title.length > 100) {
      return res.status(400).json({ error: '标题不能超过100个字符' });
    }

    if (description.length > 1000) {
      return res.status(400).json({ error: '描述不能超过1000个字符' });
    }

    const user = db.users.find(u => u.id === user_id);
    if (!user) {
      return res.status(404).json({ error: '用户不存在' });
    }

    const hasValidLocation = isValidCoordinates(parseFloat(latitude), parseFloat(longitude));

    const newWish = {
      id: db.nextWishId++,
      user_id,
      title: title.trim(),
      description: description.trim(),
      category: category || '其他',
      latitude: hasValidLocation ? parseFloat(latitude) : null,
      longitude: hasValidLocation ? parseFloat(longitude) : null,
      status: 'open',
      matched_user_id: null,
      completed_proof: null,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
      completed_at: null
    };

    db.wishes.push(newWish);
    db.markDirty();

    const wishWithDetails = getWishWithDetails(db, newWish.id);
    res.status(201).json(wishWithDetails);
  } catch (error) {
    console.error('Error in POST /:', error);
    res.status(500).json({ error: error.message || '发布心愿失败' });
  }
});

router.post('/:id/match', async (req, res) => {
  try {
    const db = req.app.get('db');
    
    const { id } = req.params;
    const { user_id } = req.body;

    if (!user_id) {
      return res.status(400).json({ error: '缺少用户ID' });
    }

    const wishIndex = db.wishes.findIndex(w => w.id === parseInt(id));
    if (wishIndex === -1) {
      return res.status(404).json({ error: '心愿不存在' });
    }

    const wish = db.wishes[wishIndex];
    
    if (isWishExpired(wish)) {
      return res.status(400).json({ error: '该心愿已过期' });
    }

    if (wish.status !== 'open') {
      return res.status(400).json({ error: '该心愿已被认领或已完成' });
    }

    if (wish.user_id === user_id) {
      return res.status(400).json({ error: '不能认领自己发布的心愿' });
    }

    wish.status = 'matched';
    wish.matched_user_id = user_id;
    wish.updated_at = new Date().toISOString();
    
    db.markDirty();

    const updated = getWishWithDetails(db, id);
    res.json(updated);
  } catch (error) {
    console.error('Error in POST /:id/match:', error);
    res.status(500).json({ error: error.message || '认领心愿失败' });
  }
});

router.post('/:id/complete', upload.single('proof'), async (req, res) => {
  try {
    const db = req.app.get('db');
    
    const { id } = req.params;
    const { user_id } = req.body;

    if (!user_id) {
      return res.status(400).json({ error: '缺少用户ID' });
    }

    if (!req.file) {
      return res.status(400).json({ error: '请上传完成凭证' });
    }

    const wishIndex = db.wishes.findIndex(w => w.id === parseInt(id));
    if (wishIndex === -1) {
      return res.status(404).json({ error: '心愿不存在' });
    }

    const wish = db.wishes[wishIndex];

    if (wish.matched_user_id !== user_id) {
      return res.status(403).json({ error: '只有认领者可以标记完成' });
    }

    if (wish.status !== 'matched') {
      return res.status(400).json({ error: '该心愿状态不允许标记完成' });
    }

    const originalPath = req.file.path;
    const originalExt = path.extname(req.file.filename).toLowerCase();
    const baseName = path.basename(req.file.filename, originalExt);
    const timestamp = Date.now();
    const compressedExt = originalExt === '.gif' ? '.gif' : '.jpg';
    const compressedFileName = `compressed-${baseName}-${timestamp}${compressedExt}`;
    const compressedPath = path.join(__dirname, '..', 'uploads', compressedFileName);

    try {
      let sharpPipeline = sharp(originalPath)
        .resize({ width: 1200, height: 1200, fit: 'inside', withoutEnlargement: true });

      if (originalExt === '.gif') {
        sharpPipeline = sharpPipeline.gif();
      } else if (originalExt === '.png') {
        sharpPipeline = sharpPipeline.png({ quality: 80 });
      } else {
        sharpPipeline = sharpPipeline.jpeg({ quality: 70 });
      }

      await sharpPipeline.toFile(compressedPath);

      try {
        fs.unlinkSync(originalPath);
      } catch (unlinkErr) {
        console.warn('Failed to delete original file:', unlinkErr.message);
      }

      const compressedStats = fs.statSync(compressedPath);
      const originalStats = fs.existsSync(originalPath) ? fs.statSync(originalPath) : null;
      
      if (originalStats && compressedStats.size > originalStats.size) {
        console.log('Compressed file is larger than original, using original file');
        const proofPath = `/uploads/${req.file.filename}`;
        try {
          fs.unlinkSync(compressedPath);
        } catch (e) {
          console.warn('Failed to delete compressed file:', e.message);
        }
        
        wish.status = 'completed';
        wish.completed_proof = proofPath;
        wish.completed_at = new Date().toISOString();
        wish.updated_at = new Date().toISOString();
        
        db.markDirty();

        const updated = getWishWithDetails(db, id);
        res.json(updated);
        return;
      }

      const proofPath = `/uploads/${compressedFileName}`;

      wish.status = 'completed';
      wish.completed_proof = proofPath;
      wish.completed_at = new Date().toISOString();
      wish.updated_at = new Date().toISOString();
      
      db.markDirty();

      const updated = getWishWithDetails(db, id);
      res.json(updated);
    } catch (compressError) {
      console.error('Image compression failed:', compressError);
      const proofPath = `/uploads/${req.file.filename}`;

      wish.status = 'completed';
      wish.completed_proof = proofPath;
      wish.completed_at = new Date().toISOString();
      wish.updated_at = new Date().toISOString();
      
      db.markDirty();

      const updated = getWishWithDetails(db, id);
      res.json(updated);
    }
  } catch (error) {
    console.error('Error in POST /:id/complete:', error);
    res.status(500).json({ error: error.message || '标记完成失败' });
  }
});

router.post('/:id/close', async (req, res) => {
  try {
    const db = req.app.get('db');
    
    const { id } = req.params;
    const { user_id } = req.body;

    if (!user_id) {
      return res.status(400).json({ error: '缺少用户ID' });
    }

    const wishIndex = db.wishes.findIndex(w => w.id === parseInt(id));
    if (wishIndex === -1) {
      return res.status(404).json({ error: '心愿不存在' });
    }

    const wish = db.wishes[wishIndex];

    const isPoster = wish.user_id === user_id;
    const isFulfiller = wish.matched_user_id === user_id;

    if (!isPoster && !isFulfiller) {
      return res.status(403).json({ error: '只有相关用户可以操作' });
    }

    if (wish.status !== 'completed') {
      return res.status(400).json({ error: '只能在完成后关闭心愿' });
    }

    wish.status = 'closed';
    wish.updated_at = new Date().toISOString();
    
    db.markDirty();

    const updated = getWishWithDetails(db, id);
    res.json(updated);
  } catch (error) {
    console.error('Error in POST /:id/close:', error);
    res.status(500).json({ error: error.message || '关闭心愿失败' });
  }
});

module.exports = router;

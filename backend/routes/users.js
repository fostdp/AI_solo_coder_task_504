const express = require('express');
const { v4: uuidv4 } = require('uuid');
const router = express.Router();

router.post('/register', async (req, res) => {
  try {
    const db = req.app.get('db');
    const helpers = req.app.get('helpers');
    const { isValidCoordinates } = require('../utils');
    
    const userId = uuidv4();
    const nickname = helpers.generateNickname();
    const avatarColor = helpers.generateColor();
    
    const { latitude, longitude } = req.body || {};
    const hasValidLocation = isValidCoordinates(parseFloat(latitude), parseFloat(longitude));

    const newUser = {
      id: userId,
      nickname,
      avatar_color: avatarColor,
      latitude: hasValidLocation ? parseFloat(latitude) : null,
      longitude: hasValidLocation ? parseFloat(longitude) : null,
      created_at: new Date().toISOString()
    };
    
    db.users.push(newUser);
    db.markDirty();

    res.json({ 
      id: userId, 
      nickname, 
      avatarColor,
      latitude: newUser.latitude,
      longitude: newUser.longitude
    });
  } catch (error) {
    console.error('Error in /register:', error);
    res.status(500).json({ error: error.message || '注册失败' });
  }
});

router.put('/:id/location', async (req, res) => {
  try {
    const db = req.app.get('db');
    const { isValidCoordinates } = require('../utils');
    const { id } = req.params;
    const { latitude, longitude } = req.body;

    const userIndex = db.users.findIndex(u => u.id === id);
    if (userIndex === -1) {
      return res.status(404).json({ error: '用户不存在' });
    }

    if (!isValidCoordinates(parseFloat(latitude), parseFloat(longitude))) {
      return res.status(400).json({ error: '无效的坐标信息' });
    }

    db.users[userIndex].latitude = parseFloat(latitude);
    db.users[userIndex].longitude = parseFloat(longitude);
    db.markDirty();

    const updated = db.users[userIndex];
    res.json({
      id: updated.id,
      latitude: updated.latitude,
      longitude: updated.longitude
    });
  } catch (error) {
    console.error('Error in PUT /:id/location:', error);
    res.status(500).json({ error: error.message || '更新位置失败' });
  }
});

router.get('/:id', async (req, res) => {
  try {
    const db = req.app.get('db');
    const { id } = req.params;

    const user = db.users.find(u => u.id === id);
    
    if (!user) {
      return res.status(404).json({ error: '用户不存在' });
    }

    const postedCount = db.wishes.filter(w => w.user_id === id).length;
    const fulfilledCount = db.wishes.filter(w => w.matched_user_id === id && w.status === 'closed').length;
    
    const userReviews = db.reviews.filter(r => r.reviewee_id === id);
    const avgRating = userReviews.length > 0 
      ? userReviews.reduce((sum, r) => sum + r.rating, 0) / userReviews.length 
      : null;

    res.json({
      ...user,
      stats: {
        postedWishes: postedCount,
        fulfilledWishes: fulfilledCount,
        averageRating: avgRating ? parseFloat(avgRating).toFixed(1) : null
      }
    });
  } catch (error) {
    console.error('Error in /:id:', error);
    res.status(500).json({ error: error.message || '获取用户信息失败' });
  }
});

router.put('/:id', async (req, res) => {
  try {
    const db = req.app.get('db');
    const { id } = req.params;
    const { nickname } = req.body;

    if (!nickname || nickname.trim().length < 1 || nickname.trim().length > 20) {
      return res.status(400).json({ error: '昵称长度必须在1-20个字符之间' });
    }

    const userIndex = db.users.findIndex(u => u.id === id);
    if (userIndex === -1) {
      return res.status(404).json({ error: '用户不存在' });
    }

    db.users[userIndex].nickname = nickname.trim();
    db.markDirty();
    
    const updated = db.users[userIndex];
    res.json({
      id: updated.id,
      nickname: updated.nickname,
      avatarColor: updated.avatar_color
    });
  } catch (error) {
    console.error('Error in PUT /:id:', error);
    res.status(500).json({ error: error.message || '更新昵称失败' });
  }
});

module.exports = router;

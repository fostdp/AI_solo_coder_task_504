const express = require('express');
const router = express.Router();

router.post('/', async (req, res) => {
  try {
    const db = req.app.get('db');
    
    const { user_id, wish_id, rating, comment } = req.body;

    if (!user_id || !wish_id || !rating) {
      return res.status(400).json({ error: '缺少必要字段' });
    }

    if (rating < 1 || rating > 5) {
      return res.status(400).json({ error: '评分必须在1-5之间' });
    }

    const wish = db.wishes.find(w => w.id === parseInt(wish_id));
    if (!wish) {
      return res.status(404).json({ error: '心愿不存在' });
    }

    const isPoster = wish.user_id === user_id;
    const isFulfiller = wish.matched_user_id === user_id;

    if (!isPoster && !isFulfiller) {
      return res.status(403).json({ error: '只有相关用户可以评价' });
    }

    const reviewee_id = isPoster ? wish.matched_user_id : wish.user_id;
    if (!reviewee_id) {
      return res.status(400).json({ error: '该心愿没有匹配的用户可评价' });
    }

    const existingReview = db.reviews.find(
      r => r.wish_id === parseInt(wish_id) && r.reviewer_id === user_id
    );
    if (existingReview) {
      return res.status(400).json({ error: '您已经评价过了' });
    }

    const newReview = {
      id: db.nextReviewId++,
      reviewer_id: user_id,
      reviewee_id,
      wish_id: parseInt(wish_id),
      rating: parseInt(rating),
      comment: comment || '',
      created_at: new Date().toISOString()
    };

    db.reviews.push(newReview);
    db.markDirty();

    const reviewer = db.users.find(u => u.id === user_id);
    res.status(201).json({
      ...newReview,
      reviewer_name: reviewer?.nickname,
      reviewer_color: reviewer?.avatar_color
    });
  } catch (error) {
    console.error('Error in POST /:', error);
    res.status(500).json({ error: error.message || '提交评价失败' });
  }
});

router.get('/user/:userId', async (req, res) => {
  try {
    const db = req.app.get('db');
    const { userId } = req.params;

    const reviews = db.reviews
      .filter(r => r.reviewee_id === userId)
      .map(r => {
        const reviewer = db.users.find(u => u.id === r.reviewer_id);
        const wish = db.wishes.find(w => w.id === r.wish_id);
        return {
          ...r,
          reviewer_name: reviewer?.nickname,
          reviewer_color: reviewer?.avatar_color,
          wish_title: wish?.title
        };
      })
      .sort((a, b) => new Date(b.created_at) - new Date(a.created_at));

    res.json(reviews);
  } catch (error) {
    console.error('Error in GET /user/:userId:', error);
    res.status(500).json({ error: error.message || '获取评价列表失败' });
  }
});

module.exports = router;

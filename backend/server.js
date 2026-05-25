const express = require('express');
const cors = require('cors');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const sharp = require('sharp');
const { v4: uuidv4 } = require('uuid');

const app = express();
const PORT = 5000;
const WISH_EXPIRE_DAYS = 7;
const REVIEW_TIMEOUT_DAYS = 3;

const WISH_CATEGORIES = [
  { id: 'help', name: '求助', icon: '🆘' },
  { id: 'give', name: '赠送', icon: '🎁' },
  { id: 'service', name: '服务', icon: '🛠️' },
  { id: 'company', name: '陪伴', icon: '🤝' },
  { id: 'other', name: '其他', icon: '✨' }
];

app.use(cors());
app.use(express.json());
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

const uploadsDir = path.join(__dirname, 'uploads');
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, uploadsDir);
  },
  filename: (req, file, cb) => {
    cb(null, `${Date.now()}-${file.originalname}`);
  }
});

const upload = multer({ 
  storage,
  fileFilter: (req, file, cb) => {
    if (file.mimetype.startsWith('image/')) {
      cb(null, true);
    } else {
      cb(new Error('Only image files are allowed!'), false);
    }
  },
  limits: { fileSize: 10 * 1024 * 1024 }
});

let wishes = [];
let reviews = [];

const isWishExpired = (wish) => {
  if (wish.status !== 'pending') return false;
  const createdAt = new Date(wish.createdAt);
  const expireAt = new Date(createdAt.getTime() + WISH_EXPIRE_DAYS * 24 * 60 * 60 * 1000);
  return new Date() > expireAt;
};

const getAvailablePendingWishes = () => {
  return wishes.filter(w => w.status === 'pending' && !isWishExpired(w));
};

const shouldAutoCompleteReview = (wish) => {
  if (wish.status !== 'completed') return false;
  const completedAt = new Date(wish.completedAt);
  const timeoutAt = new Date(completedAt.getTime() + REVIEW_TIMEOUT_DAYS * 24 * 60 * 60 * 1000);
  return new Date() > timeoutAt;
};

const calculateDistance = (lat1, lon1, lat2, lon2) => {
  const R = 6371;
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLon = (lon2 - lon1) * Math.PI / 180;
  const a = Math.sin(dLat/2) * Math.sin(dLat/2) +
            Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
            Math.sin(dLon/2) * Math.sin(dLon/2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
  return R * c;
};

app.get('/api/wishes', (req, res) => {
  const { status, category, lat, lng, maxDistance } = req.query;
  let filteredWishes = wishes.map(wish => ({
    ...wish,
    isExpired: isWishExpired(wish),
    shouldAutoReview: shouldAutoCompleteReview(wish),
    distance: null
  }));
  
  if (status) {
    filteredWishes = filteredWishes.filter(w => w.status === status);
  }
  
  if (category) {
    filteredWishes = filteredWishes.filter(w => w.category === category);
  }
  
  if (lat && lng) {
    const userLat = parseFloat(lat);
    const userLng = parseFloat(lng);
    const maxDist = maxDistance ? parseFloat(maxDistance) : 10;
    
    filteredWishes = filteredWishes.map(wish => {
      if (wish.location && wish.location.lat && wish.location.lng) {
        const dist = calculateDistance(userLat, userLng, wish.location.lat, wish.location.lng);
        return { ...wish, distance: Math.round(dist * 100) / 100 };
      }
      return wish;
    });
    
    filteredWishes = filteredWishes.filter(w => 
      w.distance === null || w.distance <= maxDist
    );
    
    filteredWishes.sort((a, b) => {
      if (a.distance === null) return 1;
      if (b.distance === null) return -1;
      return a.distance - b.distance;
    });
  }
  
  res.json(filteredWishes);
});

app.get('/api/wishes/:id', (req, res) => {
  const wish = wishes.find(w => w.id === req.params.id);
  if (!wish) {
    return res.status(404).json({ error: 'Wish not found' });
  }
  res.json({
    ...wish,
    isExpired: isWishExpired(wish),
    shouldAutoReview: shouldAutoCompleteReview(wish)
  });
});

app.get('/api/categories', (req, res) => {
  res.json(WISH_CATEGORIES);
});

app.post('/api/wishes', (req, res) => {
  const { content, anonymousName, category, location, locationName } = req.body;
  if (!content) {
    return res.status(400).json({ error: 'Content is required' });
  }
  
  const validCategory = WISH_CATEGORIES.find(c => c.id === category);
  
  const newWish = {
    id: uuidv4(),
    content,
    anonymousName: anonymousName || `匿名用户${Math.floor(Math.random() * 10000)}`,
    category: validCategory ? category : 'other',
    categoryName: validCategory ? validCategory.name : '其他',
    categoryIcon: validCategory ? validCategory.icon : '✨',
    location: location || null,
    locationName: locationName || null,
    status: 'pending',
    createdAt: new Date().toISOString(),
    expireAt: new Date(Date.now() + WISH_EXPIRE_DAYS * 24 * 60 * 60 * 1000).toISOString(),
    claimedBy: null,
    claimedAt: null,
    proofImage: null,
    completedAt: null,
    reviewDeadline: null
  };
  
  wishes.unshift(newWish);
  res.status(201).json(newWish);
});

app.get('/api/wishes/random/match', (req, res) => {
  const { category, lat, lng, maxDistance } = req.query;
  let availableWishes = getAvailablePendingWishes();
  
  if (category) {
    availableWishes = availableWishes.filter(w => w.category === category);
  }
  
  if (lat && lng && availableWishes.length > 0) {
    const userLat = parseFloat(lat);
    const userLng = parseFloat(lng);
    const maxDist = maxDistance ? parseFloat(maxDistance) : 10;
    
    availableWishes = availableWishes.filter(wish => {
      if (wish.location && wish.location.lat && wish.location.lng) {
        const dist = calculateDistance(userLat, userLng, wish.location.lat, wish.location.lng);
        return dist <= maxDist;
      }
      return true;
    });
  }
  
  if (availableWishes.length === 0) {
    return res.status(404).json({ error: 'No available wishes for matching' });
  }
  
  const randomWish = availableWishes[Math.floor(Math.random() * availableWishes.length)];
  res.json({
    ...randomWish,
    isExpired: false
  });
});

app.put('/api/wishes/:id/claim', (req, res) => {
  const wishIndex = wishes.findIndex(w => w.id === req.params.id);
  if (wishIndex === -1) {
    return res.status(404).json({ error: 'Wish not found' });
  }
  
  const wish = wishes[wishIndex];
  
  if (isWishExpired(wish)) {
    return res.status(400).json({ error: 'Wish has expired and cannot be claimed' });
  }
  
  if (wish.status !== 'pending') {
    return res.status(400).json({ error: 'Wish is not available for claiming' });
  }
  
  const { claimerName } = req.body;
  wish.status = 'claimed';
  wish.claimedBy = claimerName || `好心人${Math.floor(Math.random() * 10000)}`;
  wish.claimedAt = new Date().toISOString();
  
  res.json(wish);
});

app.put('/api/wishes/:id/complete', upload.single('proof'), async (req, res) => {
  const wishIndex = wishes.findIndex(w => w.id === req.params.id);
  if (wishIndex === -1) {
    return res.status(404).json({ error: 'Wish not found' });
  }
  
  const wish = wishes[wishIndex];
  if (wish.status !== 'claimed') {
    return res.status(400).json({ error: 'Wish is not in claimed status' });
  }
  
  if (req.file) {
    try {
      const originalPath = req.file.path;
      const compressedFilename = `compressed-${req.file.filename}`;
      const compressedPath = path.join(uploadsDir, compressedFilename);
      
      await sharp(originalPath)
        .resize(1920, 1080, { fit: 'inside', withoutEnlargement: true })
        .jpeg({ quality: 70 })
        .toFile(compressedPath);
      
      fs.unlinkSync(originalPath);
      
      wish.proofImage = `/uploads/${compressedFilename}`;
    } catch (err) {
      console.error('Image compression error:', err);
      wish.proofImage = `/uploads/${req.file.filename}`;
    }
  }
  
  wish.status = 'completed';
  wish.completedAt = new Date().toISOString();
  wish.reviewDeadline = new Date(Date.now() + REVIEW_TIMEOUT_DAYS * 24 * 60 * 60 * 1000).toISOString();
  
  res.json(wish);
});

app.post('/api/wishes/:id/review', (req, res) => {
  const wish = wishes.find(w => w.id === req.params.id);
  if (!wish) {
    return res.status(404).json({ error: 'Wish not found' });
  }
  
  if (wish.status !== 'completed') {
    return res.status(400).json({ error: 'Wish is not completed yet' });
  }
  
  const { rating, comment, reviewerName, reviewerRole } = req.body;
  
  const existingReviews = reviews.filter(r => r.wishId === req.params.id);
  const creatorReview = existingReviews.find(r => r.reviewerRole === 'creator');
  const claimerReview = existingReviews.find(r => r.reviewerRole === 'claimer');
  
  if (reviewerRole === 'creator' && creatorReview) {
    return res.status(400).json({ error: 'Creator has already reviewed this wish' });
  }
  if (reviewerRole === 'claimer' && claimerReview) {
    return res.status(400).json({ error: 'Claimer has already reviewed this wish' });
  }
  
  const newReview = {
    id: uuidv4(),
    wishId: req.params.id,
    rating: parseInt(rating),
    comment,
    reviewerName: reviewerName || `匿名评价者`,
    reviewerRole: reviewerRole || 'other',
    createdAt: new Date().toISOString()
  };
  
  reviews.push(newReview);
  
  const updatedReviews = reviews.filter(r => r.wishId === req.params.id);
  const hasCreatorReview = updatedReviews.some(r => r.reviewerRole === 'creator');
  const hasClaimerReview = updatedReviews.some(r => r.reviewerRole === 'claimer');
  
  if (hasCreatorReview && hasClaimerReview) {
    wish.status = 'reviewed';
    wish.reviewCompletedAt = new Date().toISOString();
  }
  
  res.status(201).json({
    review: newReview,
    reviewStatus: {
      hasCreatorReview,
      hasClaimerReview,
      isFullyReviewed: hasCreatorReview && hasClaimerReview,
      canAutoComplete: shouldAutoCompleteReview(wish)
    }
  });
});

app.post('/api/wishes/:id/auto-review', (req, res) => {
  const wish = wishes.find(w => w.id === req.params.id);
  if (!wish) {
    return res.status(404).json({ error: 'Wish not found' });
  }
  
  if (wish.status !== 'completed') {
    return res.status(400).json({ error: 'Wish is not in completed status' });
  }
  
  if (!shouldAutoCompleteReview(wish)) {
    return res.status(400).json({ error: 'Review timeout has not been reached yet' });
  }
  
  const existingReviews = reviews.filter(r => r.wishId === req.params.id);
  const creatorReview = existingReviews.find(r => r.reviewerRole === 'creator');
  const claimerReview = existingReviews.find(r => r.reviewerRole === 'claimer');
  
  const autoReviews = [];
  
  if (!creatorReview) {
    const autoCreatorReview = {
      id: uuidv4(),
      wishId: req.params.id,
      rating: 5,
      comment: '系统自动好评（超时未评价）',
      reviewerName: wish.anonymousName,
      reviewerRole: 'creator',
      isAutoReview: true,
      createdAt: new Date().toISOString()
    };
    reviews.push(autoCreatorReview);
    autoReviews.push(autoCreatorReview);
  }
  
  if (!claimerReview) {
    const autoClaimerReview = {
      id: uuidv4(),
      wishId: req.params.id,
      rating: 5,
      comment: '系统自动好评（超时未评价）',
      reviewerName: wish.claimedBy,
      reviewerRole: 'claimer',
      isAutoReview: true,
      createdAt: new Date().toISOString()
    };
    reviews.push(autoClaimerReview);
    autoReviews.push(autoClaimerReview);
  }
  
  wish.status = 'reviewed';
  wish.reviewCompletedAt = new Date().toISOString();
  
  res.json({
    message: 'Auto review completed',
    autoReviews,
    totalReviews: reviews.filter(r => r.wishId === req.params.id).length
  });
});

app.get('/api/wishes/:id/reviews', (req, res) => {
  const wishReviews = reviews.filter(r => r.wishId === req.params.id);
  const wish = wishes.find(w => w.id === req.params.id);
  
  res.json({
    reviews: wishReviews,
    reviewStatus: {
      hasCreatorReview: wishReviews.some(r => r.reviewerRole === 'creator'),
      hasClaimerReview: wishReviews.some(r => r.reviewerRole === 'claimer'),
      isFullyReviewed: wishReviews.filter(r => ['creator', 'claimer'].includes(r.reviewerRole)).length >= 2,
      canAutoComplete: wish ? shouldAutoCompleteReview(wish) : false,
      reviewDeadline: wish?.reviewDeadline
    }
  });
});

app.get('/api/stats', (req, res) => {
  const expiredCount = wishes.filter(w => isWishExpired(w)).length;
  const stats = {
    total: wishes.length,
    pending: wishes.filter(w => w.status === 'pending').length,
    availablePending: getAvailablePendingWishes().length,
    expired: expiredCount,
    claimed: wishes.filter(w => w.status === 'claimed').length,
    completed: wishes.filter(w => w.status === 'completed').length,
    reviewed: wishes.filter(w => w.status === 'reviewed').length
  };
  res.json(stats);
});

app.delete('/api/wishes/cleanup-expired', (req, res) => {
  const beforeCount = wishes.length;
  wishes = wishes.filter(w => !isWishExpired(w));
  const cleanedCount = beforeCount - wishes.length;
  
  res.json({
    message: `Cleaned up ${cleanedCount} expired wishes`,
    cleanedCount,
    remainingCount: wishes.length
  });
});

if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`Server running on http://localhost:${PORT}`);
    console.log(`Wish expiration: ${WISH_EXPIRE_DAYS} days`);
    console.log(`Review timeout: ${REVIEW_TIMEOUT_DAYS} days`);
  });
}

const resetTestData = () => {
  wishes = [];
  reviews = [];
};

const createTestWish = (overrides = {}) => {
  const wish = {
    id: uuidv4(),
    content: '测试心愿内容',
    anonymousName: '测试用户',
    status: 'pending',
    createdAt: new Date().toISOString(),
    expireAt: new Date(Date.now() + WISH_EXPIRE_DAYS * 24 * 60 * 60 * 1000).toISOString(),
    claimedBy: null,
    claimedAt: null,
    proofImage: null,
    completedAt: null,
    reviewDeadline: null,
    ...overrides
  };
  wishes.push(wish);
  return wish;
};

module.exports = {
  app,
  wishes,
  reviews,
  isWishExpired,
  shouldAutoCompleteReview,
  getAvailablePendingWishes,
  resetTestData,
  createTestWish,
  WISH_EXPIRE_DAYS,
  REVIEW_TIMEOUT_DAYS,
  WISH_CATEGORIES,
  calculateDistance,
  uploadsDir
};

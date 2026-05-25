import React, { useState, useEffect } from 'react';
import { api } from './api';

function App() {
  const [wishes, setWishes] = useState([]);
  const [stats, setStats] = useState({ total: 0, pending: 0, availablePending: 0, expired: 0, claimed: 0, completed: 0, reviewed: 0 });
  const [categories, setCategories] = useState([]);
  const [filter, setFilter] = useState('all');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [userLocation, setUserLocation] = useState(null);
  const [maxDistance, setMaxDistance] = useState(10);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showMatchModal, setShowMatchModal] = useState(false);
  const [showCompleteModal, setShowCompleteModal] = useState(false);
  const [showReviewModal, setShowReviewModal] = useState(false);
  const [showFilterPanel, setShowFilterPanel] = useState(false);
  const [selectedWish, setSelectedWish] = useState(null);
  const [matchedWish, setMatchedWish] = useState(null);
  const [newWish, setNewWish] = useState({ content: '', anonymousName: '', category: 'help', locationName: '' });
  const [completeData, setCompleteData] = useState({ proof: null });
  const [reviewData, setReviewData] = useState({ rating: 0, comment: '', reviewerName: '', reviewerRole: 'creator' });
  const [wishReviews, setWishReviews] = useState([]);
  const [reviewStatus, setReviewStatus] = useState(null);
  const [gettingLocation, setGettingLocation] = useState(false);

  useEffect(() => {
    loadCategories();
    loadWishes();
    loadStats();
    getUserLocation();
  }, [filter, categoryFilter, userLocation, maxDistance]);

  const loadCategories = async () => {
    try {
      const res = await api.getCategories();
      setCategories(res.data);
    } catch (err) {
      console.error('加载分类失败:', err);
    }
  };

  const getUserLocation = () => {
    if (navigator.geolocation) {
      setGettingLocation(true);
      navigator.geolocation.getCurrentPosition(
        (position) => {
          setUserLocation({
            lat: position.coords.latitude,
            lng: position.coords.longitude
          });
          setGettingLocation(false);
        },
        () => {
          setGettingLocation(false);
          console.log('无法获取位置');
        }
      );
    }
  };

  const loadWishes = async () => {
    try {
      const params = {};
      if (filter !== 'all') params.status = filter;
      if (categoryFilter !== 'all') params.category = categoryFilter;
      if (userLocation) {
        params.lat = userLocation.lat;
        params.lng = userLocation.lng;
        params.maxDistance = maxDistance;
      }
      const res = await api.getWishes(params);
      setWishes(res.data);
    } catch (err) {
      console.error('加载心愿失败:', err);
    }
  };

  const loadStats = async () => {
    try {
      const res = await api.getStats();
      setStats(res.data);
    } catch (err) {
      console.error('加载统计失败:', err);
    }
  };

  const handleCreateWish = async () => {
    if (!newWish.content.trim()) {
      alert('请输入心愿内容');
      return;
    }
    try {
      const wishData = { ...newWish };
      if (userLocation) {
        wishData.location = userLocation;
      }
      await api.createWish(wishData);
      setShowCreateModal(false);
      setNewWish({ content: '', anonymousName: '', category: 'help', locationName: '' });
      loadWishes();
      loadStats();
    } catch (err) {
      console.error('发布心愿失败:', err);
    }
  };

  const getLocationForWish = () => {
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (position) => {
          setNewWish(prev => ({
            ...prev,
            location: {
              lat: position.coords.latitude,
              lng: position.coords.longitude
            },
            locationName: '我的位置'
          }));
        },
        () => {
          alert('无法获取位置信息');
        }
      );
    } else {
      alert('您的浏览器不支持定位功能');
    }
  };

  const handleMatchWish = async () => {
    try {
      const params = {};
      if (categoryFilter !== 'all') params.category = categoryFilter;
      if (userLocation) {
        params.lat = userLocation.lat;
        params.lng = userLocation.lng;
        params.maxDistance = maxDistance;
      }
      const res = await api.getRandomWish(params);
      setMatchedWish(res.data);
      setShowMatchModal(true);
    } catch (err) {
      if (err.response?.status === 404) {
        alert('暂时没有可匹配的心愿哦~');
      } else {
        console.error('匹配心愿失败:', err);
      }
    }
  };

  const handleClaimWish = async (wish) => {
    if (wish.isExpired) {
      alert('该心愿已过期，无法认领');
      return;
    }
    try {
      await api.claimWish(wish.id, { claimerName: '' });
      setShowMatchModal(false);
      setMatchedWish(null);
      loadWishes();
      loadStats();
      alert('认领成功！快去完成心愿吧~');
    } catch (err) {
      if (err.response?.status === 400) {
        alert(err.response.data.error);
      } else {
        console.error('认领心愿失败:', err);
      }
    }
  };

  const openCompleteModal = (wish) => {
    setSelectedWish(wish);
    setShowCompleteModal(true);
  };

  const handleCompleteWish = async () => {
    if (!completeData.proof) {
      alert('请上传完成凭证');
      return;
    }
    try {
      const formData = new FormData();
      formData.append('proof', completeData.proof);
      await api.completeWish(selectedWish.id, formData);
      setShowCompleteModal(false);
      setSelectedWish(null);
      setCompleteData({ proof: null });
      loadWishes();
      loadStats();
      alert('完成心愿成功！请在3天内完成互评~');
    } catch (err) {
      console.error('完成心愿失败:', err);
    }
  };

  const openReviewModal = async (wish) => {
    setSelectedWish(wish);
    try {
      const res = await api.getReviews(wish.id);
      setWishReviews(res.data.reviews);
      setReviewStatus(res.data.reviewStatus);
    } catch (err) {
      setWishReviews([]);
      setReviewStatus(null);
    }
    setShowReviewModal(true);
  };

  const handleAutoReview = async () => {
    if (!reviewStatus?.canAutoComplete) {
      alert('评价超时时间未到，无法自动评价');
      return;
    }
    try {
      await api.autoReview(selectedWish.id);
      const res = await api.getReviews(selectedWish.id);
      setWishReviews(res.data.reviews);
      setReviewStatus(res.data.reviewStatus);
      loadWishes();
      loadStats();
      alert('系统已自动完成评价！');
    } catch (err) {
      console.error('自动评价失败:', err);
    }
  };

  const handleAddReview = async () => {
    if (reviewData.rating === 0) {
      alert('请选择评分');
      return;
    }
    try {
      await api.addReview(selectedWish.id, reviewData);
      const res = await api.getReviews(selectedWish.id);
      setWishReviews(res.data.reviews);
      setReviewStatus(res.data.reviewStatus);
      setReviewData({ rating: 0, comment: '', reviewerName: '', reviewerRole: 'creator' });
      loadWishes();
      loadStats();
      alert('评价成功！');
    } catch (err) {
      if (err.response?.status === 400) {
        alert(err.response.data.error);
      } else {
        console.error('评价失败:', err);
      }
    }
  };

  const getAvatarColor = (name) => {
    const colors = [
      'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
      'linear-gradient(135deg, #f093fb 0%, #f5576c 100%)',
      'linear-gradient(135deg, #4facfe 0%, #00f2fe 100%)',
      'linear-gradient(135deg, #43e97b 0%, #38f9d7 100%)',
      'linear-gradient(135deg, #fa709a 0%, #fee140 100%)'
    ];
    const index = name.charCodeAt(0) % colors.length;
    return colors[index];
  };

  const getStatusText = (status) => {
    const map = { pending: '待认领', claimed: '已认领', completed: '已完成', reviewed: '已评价' };
    return map[status] || status;
  };

  const formatDate = (dateStr) => {
    return new Date(dateStr).toLocaleDateString('zh-CN');
  };

  const getRemainingDays = (deadline) => {
    if (!deadline) return null;
    const diff = new Date(deadline) - new Date();
    const days = Math.ceil(diff / (1000 * 60 * 60 * 24));
    return days > 0 ? days : 0;
  };

  return (
    <div className="app">
      <header className="header">
        <h1>✨ 心愿墙 ✨</h1>
        <p>让每一个心愿都能被温柔以待</p>
        <div className="stats">
          <div className="stat-item">
            <span>{stats.total}</span>
            <span>总心愿</span>
          </div>
          <div className="stat-item">
            <span>{stats.availablePending}</span>
            <span>可认领</span>
          </div>
          <div className="stat-item">
            <span>{stats.claimed}</span>
            <span>进行中</span>
          </div>
          <div className="stat-item">
            <span>{stats.completed}</span>
            <span>待评价</span>
          </div>
          <div className="stat-item">
            <span>{stats.reviewed}</span>
            <span>已完成</span>
          </div>
        </div>
      </header>

      <div className="actions">
        <button className="btn btn-primary" onClick={() => setShowCreateModal(true)}>
          <span>🌟</span> 发布心愿
        </button>
        <button className="btn btn-secondary" onClick={handleMatchWish}>
          <span>🎲</span> 随机匹配心愿
        </button>
      </div>

      <div className="filter-controls">
        <div className="filter-tabs">
          {['all', 'pending', 'claimed', 'completed', 'reviewed'].map((tab) => (
            <button
              key={tab}
              className={`filter-tab ${filter === tab ? 'active' : ''}`}
              onClick={() => setFilter(tab)}
            >
              {tab === 'all' ? '全部' : getStatusText(tab)}
            </button>
          ))}
        </div>
        
        <button 
          className="filter-toggle-btn"
          onClick={() => setShowFilterPanel(!showFilterPanel)}
        >
          🔍 筛选设置 {showFilterPanel ? '▲' : '▼'}
        </button>
      </div>

      {showFilterPanel && (
        <div className="filter-panel">
          <div className="filter-section">
            <h4>📋 分类筛选</h4>
            <div className="category-buttons">
              <button
                className={`category-btn ${categoryFilter === 'all' ? 'active' : ''}`}
                onClick={() => setCategoryFilter('all')}
              >
                全部分类
              </button>
              {categories.map(cat => (
                <button
                  key={cat.id}
                  className={`category-btn ${categoryFilter === cat.id ? 'active' : ''}`}
                  onClick={() => setCategoryFilter(cat.id)}
                >
                  {cat.icon} {cat.name}
                </button>
              ))}
            </div>
          </div>
          
          <div className="filter-section">
            <h4>📍 距离筛选</h4>
            <div className="distance-control">
              {gettingLocation ? (
                <span>正在获取位置...</span>
              ) : userLocation ? (
                <>
                  <span>距离范围: </span>
                  <select 
                    value={maxDistance}
                    onChange={(e) => setMaxDistance(parseInt(e.target.value))}
                  >
                    <option value={1}>1公里</option>
                    <option value={3}>3公里</option>
                    <option value={5}>5公里</option>
                    <option value={10}>10公里</option>
                    <option value={50}>50公里</option>
                  </select>
                  <button 
                    className="refresh-location-btn"
                    onClick={getUserLocation}
                  >
                    🔄 重新定位
                  </button>
                </>
              ) : (
                <button 
                  className="get-location-btn"
                  onClick={getUserLocation}
                >
                  📍 获取位置以启用距离筛选
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      <div className="waterfall">
        {wishes.map((wish) => (
          <div key={wish.id} className={`wish-card ${wish.isExpired ? 'card-expired' : ''}`}>
            <div className="wish-header">
              <div className="wish-avatar-wrap">
                <div
                  className="wish-avatar"
                  style={{ background: getAvatarColor(wish.anonymousName) }}
                >
                  {wish.anonymousName.charAt(0)}
                </div>
                {wish.categoryIcon && (
                  <span className="wish-category-icon">{wish.categoryIcon}</span>
                )}
              </div>
              <span className={`wish-status status-${wish.status}`}>
                {wish.isExpired ? '已过期' : getStatusText(wish.status)}
              </span>
            </div>
            <div className="wish-content">{wish.content}</div>
            
            {wish.proofImage && (
              <img
                src={`http://localhost:5000${wish.proofImage}`}
                alt="完成凭证"
                className="proof-image"
              />
            )}

            {wish.expireAt && wish.status === 'pending' && (
              <div className="wish-expiry">
                ⏰ 剩余 {getRemainingDays(wish.expireAt)} 天可认领
              </div>
            )}

            {wish.reviewDeadline && wish.status === 'completed' && (
              <div className="wish-expiry">
                ⏳ 评价剩余 {getRemainingDays(wish.reviewDeadline)} 天
              </div>
            )}

            <div className="wish-footer">
              <div className="wish-meta">
                <div>{wish.anonymousName}</div>
                <div>{formatDate(wish.createdAt)}</div>
                {wish.distance !== null && wish.distance !== undefined && (
                  <div className="wish-distance">📍 {wish.distance} 公里</div>
                )}
                {wish.locationName && !wish.distance && (
                  <div className="wish-distance">📍 {wish.locationName}</div>
                )}
                {wish.claimedBy && <div>认领者: {wish.claimedBy}</div>}
              </div>
              <div className="wish-actions">
                {wish.status === 'pending' && !wish.isExpired && (
                  <button
                    className="wish-btn wish-btn-claim"
                    onClick={() => handleClaimWish(wish)}
                  >
                    认领
                  </button>
                )}
                {wish.status === 'pending' && wish.isExpired && (
                  <span className="expired-label">已过期</span>
                )}
                {wish.status === 'claimed' && (
                  <button
                    className="wish-btn wish-btn-complete"
                    onClick={() => openCompleteModal(wish)}
                  >
                    完成
                  </button>
                )}
                {(wish.status === 'completed' || wish.status === 'reviewed') && (
                  <button
                    className="wish-btn wish-btn-review"
                    onClick={() => openReviewModal(wish)}
                  >
                    {wish.status === 'reviewed' ? '查看评价' : '评价'}
                  </button>
                )}
              </div>
            </div>
          </div>
        ))}
      </div>

      {showCreateModal && (
        <div className="modal-overlay" onClick={() => setShowCreateModal(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h2>🌟 发布心愿</h2>
            <div className="form-group">
              <label>心愿分类</label>
              <div className="category-select">
                {categories.map(cat => (
                  <button
                    key={cat.id}
                    className={`category-option ${newWish.category === cat.id ? 'selected' : ''}`}
                    onClick={() => setNewWish({ ...newWish, category: cat.id })}
                  >
                    {cat.icon} {cat.name}
                  </button>
                ))}
              </div>
            </div>
            <div className="form-group">
              <label>你的心愿</label>
              <textarea
                placeholder="写下你想要实现的心愿..."
                value={newWish.content}
                onChange={(e) => setNewWish({ ...newWish, content: e.target.value })}
              />
            </div>
            <div className="form-group">
              <label>你的昵称（可选）</label>
              <input
                type="text"
                placeholder="留空将使用随机昵称"
                value={newWish.anonymousName}
                onChange={(e) => setNewWish({ ...newWish, anonymousName: e.target.value })}
              />
            </div>
            <div className="form-group">
              <label>📍 位置（可选）</label>
              <div className="location-input">
                <input
                  type="text"
                  placeholder="例如：北京市朝阳区"
                  value={newWish.locationName}
                  onChange={(e) => setNewWish({ ...newWish, locationName: e.target.value })}
                />
                <button 
                  type="button" 
                  className="location-btn"
                  onClick={getLocationForWish}
                >
                  {newWish.location ? '✅ 已获取位置' : '获取当前位置'}
                </button>
              </div>
            </div>
            <p style={{ fontSize: '0.9rem', color: '#666', marginBottom: '15px' }}>
              ⚠️ 心愿发布后7天内未认领将自动过期
            </p>
            <div className="modal-actions">
              <button className="btn btn-cancel" onClick={() => setShowCreateModal(false)}>
                取消
              </button>
              <button className="btn btn-primary" onClick={handleCreateWish}>
                发布
              </button>
            </div>
          </div>
        </div>
      )}

      {showMatchModal && matchedWish && (
        <div className="modal-overlay" onClick={() => setShowMatchModal(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h2>🎲 为你匹配到心愿</h2>
            <div className="wish-card" style={{ boxShadow: 'none', border: '1px solid #eee' }}>
              <div className="wish-header">
                <div
                  className="wish-avatar"
                  style={{ background: getAvatarColor(matchedWish.anonymousName) }}
                >
                  {matchedWish.anonymousName.charAt(0)}
                </div>
                <span className="wish-status status-pending">待认领</span>
              </div>
              <div className="wish-content">{matchedWish.content}</div>
              <div className="wish-meta">
                {matchedWish.anonymousName} · {formatDate(matchedWish.createdAt)}
              </div>
            </div>
            <div className="modal-actions">
              <button className="btn btn-cancel" onClick={() => setShowMatchModal(false)}>
                再看看
              </button>
              <button className="btn btn-primary" onClick={() => handleClaimWish(matchedWish)}>
                认领这个心愿
              </button>
            </div>
          </div>
        </div>
      )}

      {showCompleteModal && selectedWish && (
        <div className="modal-overlay" onClick={() => setShowCompleteModal(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h2>✅ 完成心愿</h2>
            <div className="form-group">
              <label>心愿内容</label>
              <p style={{ padding: '15px', background: '#f8f9fa', borderRadius: '10px' }}>
                {selectedWish.content}
              </p>
            </div>
            <div className="form-group">
              <label>上传完成凭证（图片）</label>
              <input
                type="file"
                accept="image/*"
                onChange={(e) => setCompleteData({ proof: e.target.files[0] })}
              />
              <p style={{ fontSize: '0.85rem', color: '#666', marginTop: '8px' }}>
                💡 图片将自动压缩存储
              </p>
            </div>
            <div className="modal-actions">
              <button className="btn btn-cancel" onClick={() => setShowCompleteModal(false)}>
                取消
              </button>
              <button className="btn btn-primary" onClick={handleCompleteWish}>
                确认完成
              </button>
            </div>
          </div>
        </div>
      )}

      {showReviewModal && selectedWish && (
        <div className="modal-overlay" onClick={() => setShowReviewModal(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h2>⭐ 评价心愿</h2>
            <div className="form-group">
              <label>心愿内容</label>
              <p style={{ padding: '15px', background: '#f8f9fa', borderRadius: '10px' }}>
                {selectedWish.content}
              </p>
            </div>
            
            {selectedWish.proofImage && (
              <img
                src={`http://localhost:5000${selectedWish.proofImage}`}
                alt="完成凭证"
                className="proof-image"
              />
            )}

            {reviewStatus && (
              <div className="review-status-panel">
                <div className="status-row">
                  <span>发起者评价:</span>
                  <span className={reviewStatus.hasCreatorReview ? 'status-done' : 'status-pending'}>
                    {reviewStatus.hasCreatorReview ? '✓ 已评价' : '○ 待评价'}
                  </span>
                </div>
                <div className="status-row">
                  <span>认领者评价:</span>
                  <span className={reviewStatus.hasClaimerReview ? 'status-done' : 'status-pending'}>
                    {reviewStatus.hasClaimerReview ? '✓ 已评价' : '○ 待评价'}
                  </span>
                </div>
                {reviewStatus.canAutoComplete && !reviewStatus.isFullyReviewed && (
                  <div className="auto-review-note">
                    <p>⌛ 评价已超时，可触发系统自动评价</p>
                    <button className="btn btn-small" onClick={handleAutoReview}>
                      自动完成评价
                    </button>
                  </div>
                )}
                {reviewStatus.reviewDeadline && !reviewStatus.canAutoComplete && (
                  <p style={{ fontSize: '0.9rem', color: '#666', marginTop: '10px' }}>
                    ⏳ 距离自动评价还剩 {getRemainingDays(reviewStatus.reviewDeadline)} 天
                  </p>
                )}
              </div>
            )}

            {!reviewStatus?.isFullyReviewed && selectedWish.status !== 'reviewed' && (
              <>
                <div className="form-group">
                  <label>你的身份</label>
                  <select
                    value={reviewData.reviewerRole}
                    onChange={(e) => setReviewData({ ...reviewData, reviewerRole: e.target.value })}
                  >
                    <option value="creator">心愿发起者</option>
                    <option value="claimer">心愿认领者</option>
                    <option value="other">其他</option>
                  </select>
                </div>
                <div className="form-group">
                  <label>评分</label>
                  <div className="rating">
                    {[1, 2, 3, 4, 5].map((star) => (
                      <span
                        key={star}
                        className={`rating-star ${reviewData.rating >= star ? 'active' : ''}`}
                        onClick={() => setReviewData({ ...reviewData, rating: star })}
                      >
                        ★
                      </span>
                    ))}
                  </div>
                </div>
                <div className="form-group">
                  <label>评价内容</label>
                  <textarea
                    placeholder="写下你的评价..."
                    value={reviewData.comment}
                    onChange={(e) => setReviewData({ ...reviewData, comment: e.target.value })}
                  />
                </div>
                <div className="form-group">
                  <label>你的昵称（可选）</label>
                  <input
                    type="text"
                    placeholder="留空将匿名评价"
                    value={reviewData.reviewerName}
                    onChange={(e) => setReviewData({ ...reviewData, reviewerName: e.target.value })}
                  />
                </div>
                <div className="modal-actions">
                  <button className="btn btn-cancel" onClick={() => setShowReviewModal(false)}>
                    关闭
                  </button>
                  <button className="btn btn-primary" onClick={handleAddReview}>
                    提交评价
                  </button>
                </div>
              </>
            )}

            {wishReviews.length > 0 && (
              <div className="reviews-section">
                <h4>已有评价 ({wishReviews.length})</h4>
                {wishReviews.map((review) => (
                  <div key={review.id} className="review-item">
                    <div className="review-header">
                      <span className="review-rating">{'★'.repeat(review.rating)}</span>
                      <div>
                        <span style={{ color: '#666', fontSize: '0.9rem' }}>
                          {review.reviewerName}
                        </span>
                        {review.reviewerRole && (
                          <span className="reviewer-role">
                            {review.reviewerRole === 'creator' ? '发起者' : 
                             review.reviewerRole === 'claimer' ? '认领者' : '观者'}
                          </span>
                        )}
                        {review.isAutoReview && (
                          <span className="auto-review-badge">系统自动</span>
                        )}
                      </div>
                    </div>
                    {review.comment && <p className="review-comment">{review.comment}</p>}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default App;

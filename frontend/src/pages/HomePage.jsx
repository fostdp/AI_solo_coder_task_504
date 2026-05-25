import { useState, useEffect, useCallback } from 'react';
import { wishApi } from '../services/api';
import WishCard from '../components/WishCard';
import CreateWishModal from '../components/CreateWishModal';
import RandomMatchModal from '../components/RandomMatchModal';
import { useUser } from '../context/UserContext';

export default function HomePage() {
  const { user, loading: userLoading, updateLocation } = useUser();
  const [wishes, setWishes] = useState([]);
  const [categories, setCategories] = useState([{ id: '全部', name: '全部', icon: '🌟', color: '#3498DB', count: 0 }]);
  const [activeCategory, setActiveCategory] = useState('全部');
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showMatchModal, setShowMatchModal] = useState(false);
  const [loading, setLoading] = useState(true);
  const [offset, setOffset] = useState(0);
  const [hasMore, setHasMore] = useState(true);
  const [stats, setStats] = useState({ total: 0, open: 0, matched: 0, closed: 0 });
  const [maxDistance, setMaxDistance] = useState(null);
  const [locationEnabled, setLocationEnabled] = useState(false);

  const distanceOptions = [
    { label: '不限', value: null },
    { label: '5公里内', value: 5 },
    { label: '10公里内', value: 10 },
    { label: '50公里内', value: 50 },
    { label: '100公里内', value: 100 },
  ];

  const loadWishes = useCallback(async (reset = false) => {
    if (!user && !userLoading) return;
    
    const currentOffset = reset ? 0 : offset;
    setLoading(true);
    try {
      const params = {
        status: 'open',
        limit: 20,
        offset: currentOffset,
      };
      
      if (activeCategory !== '全部') {
        params.category = activeCategory;
      }
      
      if (locationEnabled && user && user.latitude != null && user.longitude != null) {
        params.lat = user.latitude;
        params.lon = user.longitude;
        if (maxDistance != null) {
          params.maxDistance = maxDistance;
        }
      }
      
      const response = await wishApi.getAll(params);
      
      if (reset) {
        setWishes(response.data.wishes);
      } else {
        setWishes(prev => [...prev, ...response.data.wishes]);
      }
      setHasMore(response.data.hasMore);
      setOffset(currentOffset + response.data.wishes.length);
    } catch (error) {
      console.error('Failed to load wishes:', error);
    } finally {
      setLoading(false);
    }
  }, [activeCategory, offset, user, userLoading, locationEnabled, maxDistance]);

  const loadStats = useCallback(async () => {
    try {
      const [allRes, openRes, matchedRes, closedRes] = await Promise.all([
        wishApi.getAll({ limit: 1 }),
        wishApi.getAll({ status: 'open', limit: 1 }),
        wishApi.getAll({ status: 'matched', limit: 1 }),
        wishApi.getAll({ status: 'closed', limit: 1 }),
      ]);
      
      setStats({
        total: allRes.data.total,
        open: openRes.data.total,
        matched: matchedRes.data.total,
        closed: closedRes.data.total,
      });
    } catch (error) {
      console.error('Failed to load stats:', error);
    }
  }, []);

  useEffect(() => {
    wishApi.getCategoriesWithStats().then(res => {
      const allCategory = { id: '全部', name: '全部', icon: '🌟', color: '#3498DB', count: res.data.total };
      setCategories([allCategory, ...res.data.categories]);
    });
  }, []);

  useEffect(() => {
    if (user && user.latitude != null) {
      setLocationEnabled(true);
    }
  }, [user]);

  useEffect(() => {
    setOffset(0);
    loadWishes(true);
    loadStats();
  }, [activeCategory, locationEnabled, maxDistance]);

  const handleEnableLocation = async () => {
    const location = await updateLocation();
    if (location) {
      setLocationEnabled(true);
    }
  };

  const handleLoadMore = () => {
    loadWishes(false);
  };

  if (userLoading || (loading && wishes.length === 0)) {
    return (
      <div className="loading">
        <div className="spinner" />
      </div>
    );
  }

  return (
    <div className="main-content">
      <div className="hero">
        <h1>让每一个心愿都被温柔以待</h1>
        <p>在这里，你可以发布心愿等待好心人来帮你实现，也可以随机匹配他人的心愿，用善意温暖这个世界</p>
        <div className="hero-actions">
          <button className="btn btn-primary" onClick={() => setShowCreateModal(true)}>
            ❤️ 发布心愿
          </button>
          <button className="btn btn-secondary" onClick={() => setShowMatchModal(true)}>
            🎲 随机匹配
          </button>
        </div>
      </div>

      <div className="stats-bar">
        <div className="stat-item">
          <div className="stat-value">{stats.total}</div>
          <div className="stat-label">总心愿数</div>
        </div>
        <div className="stat-item">
          <div className="stat-value">{stats.open}</div>
          <div className="stat-label">等待认领</div>
        </div>
        <div className="stat-item">
          <div className="stat-value">{stats.matched}</div>
          <div className="stat-label">进行中</div>
        </div>
        <div className="stat-item">
          <div className="stat-value">{stats.closed}</div>
          <div className="stat-label">已完成</div>
        </div>
      </div>

      <div className="filters">
        <div className="categories">
          {categories.map((cat) => (
            <button
              key={cat.id || cat}
              className={`category-tag ${activeCategory === (cat.id || cat) ? 'active' : ''}`}
              onClick={() => setActiveCategory(cat.id || cat)}
              style={cat.color ? { '--category-color': cat.color } : {}}
              title={cat.description}
            >
              <span className="category-icon">{cat.icon}</span>
              <span className="category-name">{cat.name || cat}</span>
              {cat.count != null && (
                <span className="category-count">{cat.count}</span>
              )}
            </button>
          ))}
        </div>
        
        <div className="distance-filter">
          {!locationEnabled ? (
            <button 
              className="btn btn-outline btn-small" 
              onClick={handleEnableLocation}
            >
              📍 开启位置筛选
            </button>
          ) : (
            <div className="distance-selector">
              <span className="distance-label">📍 距离:</span>
              <select
                className="form-select form-select-small"
                value={maxDistance ?? ''}
                onChange={(e) => setMaxDistance(e.target.value === '' ? null : parseFloat(e.target.value))}
              >
                {distanceOptions.map((opt) => (
                  <option key={opt.label} value={opt.value ?? ''}>
                    {opt.label}
                  </option>
                ))}
              </select>
              <button 
                className="btn btn-link btn-small" 
                onClick={() => { setLocationEnabled(false); setMaxDistance(null); }}
              >
                关闭
              </button>
            </div>
          )}
        </div>
      </div>

      {wishes.length === 0 ? (
        <div className="empty-state">
          <div className="empty-icon">💫</div>
          <div className="empty-title">暂无心愿</div>
          <div className="empty-desc">
            {activeCategory === '全部' 
              ? '快来发布第一个心愿吧！' 
              : `这个分类还没有心愿，换个分类看看？`}
          </div>
        </div>
      ) : (
        <>
          <div className="masonry-grid">
            {wishes.map((wish) => (
              <WishCard key={wish.id} wish={wish} />
            ))}
          </div>
          
          {hasMore && (
            <div className="load-more">
              <button 
                className="btn btn-secondary" onClick={handleLoadMore} disabled={loading}>
                {loading ? '加载中...' : '加载更多'}
              </button>
            </div>
          )}
        </>
      )}

      {showCreateModal && (
        <CreateWishModal 
          onClose={() => setShowCreateModal(false)}
          onSuccess={() => { loadWishes(true); loadStats(); }}
        />
      )}

      {showMatchModal && (
        <RandomMatchModal onClose={() => { setShowMatchModal(false); loadStats(); }} />
      )}
    </div>
  );
}

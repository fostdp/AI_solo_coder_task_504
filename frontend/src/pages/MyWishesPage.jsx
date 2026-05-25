import { useState, useEffect, useCallback } from 'react';
import { wishApi } from '../services/api';
import WishCard from '../components/WishCard';
import { useUser } from '../context/UserContext';

export default function MyWishesPage() {
  const { user, loading: userLoading } = useUser();
  const [activeTab, setActiveTab] = useState('posted');
  const [wishes, setWishes] = useState([]);
  const [loading, setLoading] = useState(true);

  const loadWishes = useCallback(async () => {
    if (!user) return;
    
    setLoading(true);
    try {
      let params = { userId: user.id };
      
      if (activeTab === 'fulfilled') {
        // 认领的心愿
      }
      
      const response = await wishApi.getAll(params);
      
      let filtered = response.data.wishes;
      if (activeTab === 'posted') {
        filtered = response.data.wishes.filter(w => w.user_id === user.id);
      } else if (activeTab === 'fulfilled') {
        filtered = response.data.wishes.filter(w => w.matched_user_id === user.id);
      }
      
      setWishes(filtered);
    } catch (error) {
      console.error('Failed to load wishes:', error);
    } finally {
      setLoading(false);
    }
  }, [user, activeTab]);

  useEffect(() => {
    if (user) {
      loadWishes();
    }
  }, [user, loadWishes]);

  if (userLoading || loading) {
    return (
      <div className="loading">
        <div className="spinner" />
      </div>
    );
  }

  return (
    <div className="main-content">
      <div className="page-header">
        <h1 className="page-title">我的心愿</h1>
        <p className="page-desc">查看你发布和认领的心愿</p>
      </div>

      <div className="my-wishes-tabs">
        <button
          className={`tab-btn ${activeTab === 'posted' ? 'active' : ''}`}
          onClick={() => setActiveTab('posted')}
        >
          我发布的
        </button>
        <button
          className={`tab-btn ${activeTab === 'fulfilled' ? 'active' : ''}`}
          onClick={() => setActiveTab('fulfilled')}
        >
          我认领的
        </button>
      </div>

      {wishes.length === 0 ? (
        <div className="empty-state">
          <div className="empty-icon">
            {activeTab === 'posted' ? '✏️' : '🎁'}
          </div>
          <div className="empty-title">
            {activeTab === 'posted' ? '还没有发布过心愿' : '还没有认领过心愿'}
          </div>
          <div className="empty-desc">
            {activeTab === 'posted' 
              ? '发布你的第一个心愿吧' 
              : '去首页随机匹配一个心愿来帮助他人'}
          </div>
        </div>
      ) : (
        <div className="masonry-grid">
          {wishes.map((wish) => (
            <WishCard key={wish.id} wish={wish} />
          ))}
        </div>
      )}
    </div>
  );
}

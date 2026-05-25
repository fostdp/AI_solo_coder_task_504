import { useState, useEffect } from 'react';
import { wishApi } from '../services/api';
import { useUser } from '../context/UserContext';
import { useToast } from './Toast';

export default function RandomMatchModal({ onClose }) {
  const { user } = useUser();
  const { showToast } = useToast();
  const [phase, setPhase] = useState('searching');
  const [wish, setWish] = useState(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => {
      findWish();
    }, 1500);
    return () => clearTimeout(timer);
  }, []);

  const findWish = async () => {
    try {
      const response = await wishApi.getRandom(user?.id);
      if (response.data) {
        setWish(response.data);
        setPhase('found');
      } else {
        setPhase('empty');
      }
    } catch (error) {
      setPhase('empty');
    }
  };

  const handleMatch = async () => {
    if (!wish) return;
    setLoading(true);
    try {
      await wishApi.match(wish.id, user.id);
      showToast('认领成功！快去完成这个心愿吧', 'success');
      setPhase('matched');
    } catch (error) {
      showToast(error.response?.data?.error || '认领失败', 'error');
      setLoading(false);
    }
  };

  return (
    <div className="match-animation">
      {phase === 'searching' && (
        <div className="match-card">
          <div className="loading">
            <div className="spinner" />
          </div>
          <h2 className="match-title" style={{ marginTop: '20px' }}>正在为你匹配心愿...</h2>
          <p className="match-desc">寻找需要帮助的人</p>
        </div>
      )}

      {phase === 'found' && wish && (
        <div className="match-card">
          <div className="match-icon">✨</div>
          <h2 className="match-title">找到一个心愿！</h2>
          <p className="match-desc">{wish.title}</p>
          <div style={{ 
            padding: '16px', 
            background: '#f5f5f5', 
            borderRadius: '8px',
            textAlign: 'left',
            marginBottom: '24px',
            color: '#666',
            fontSize: '14px',
            lineHeight: '1.6'
          }}>
            {wish.description}
          </div>
          <div style={{ display: 'flex', gap: '12px', justifyContent: 'center' }}>
            <button 
              className="btn btn-outline" 
              onClick={findWish}
              disabled={loading}
            >
              换一个
            </button>
            <button 
              className="btn btn-primary" 
              onClick={handleMatch}
              disabled={loading}
            >
              {loading ? '认领中...' : '我来帮TA'}
            </button>
          </div>
          <button 
            style={{ 
              marginTop: '16px', 
              background: 'none', 
              border: 'none', 
              color: '#999', 
              cursor: 'pointer' 
            }}
            onClick={onClose}
          >
            稍后再说
          </button>
        </div>
      )}

      {phase === 'matched' && (
        <div className="match-card">
          <div className="match-icon">🎉</div>
          <h2 className="match-title">认领成功！</h2>
          <p className="match-desc">感谢你的善意，快去帮助TA完成心愿吧</p>
          <button className="btn btn-primary" onClick={onClose}>
            查看详情
          </button>
        </div>
      )}

      {phase === 'empty' && (
        <div className="match-card">
          <div className="match-icon">💫</div>
          <h2 className="match-title">暂时没有待认领的心愿</h2>
          <p className="match-desc">可以先发布自己的心愿，或者稍后再来看看</p>
          <button className="btn btn-primary" onClick={onClose}>
            好的
          </button>
        </div>
      )}
    </div>
  );
}

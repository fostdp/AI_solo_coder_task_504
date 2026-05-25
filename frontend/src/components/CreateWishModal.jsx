import { useState } from 'react';
import { wishApi } from '../services/api';
import { useUser } from '../context/UserContext';
import { useToast } from './Toast';

export default function CreateWishModal({ onClose, onSuccess }) {
  const { user } = useUser();
  const { showToast } = useToast();
  const [formData, setFormData] = useState({
    title: '',
    description: '',
    category: '生活',
    useMyLocation: true,
  });
  const [loading, setLoading] = useState(false);

  const categories = ['学习', '生活', '情感', '技能', '其他'];

  const handleSubmit = async (e) => {
    e.preventDefault();
    
    if (!formData.title.trim()) {
      showToast('请输入心愿标题', 'error');
      return;
    }
    if (!formData.description.trim()) {
      showToast('请输入心愿描述', 'error');
      return;
    }

    setLoading(true);
    try {
      const createData = {
        user_id: user.id,
        title: formData.title,
        description: formData.description,
        category: formData.category,
      };
      
      if (formData.useMyLocation && user && user.latitude != null && user.longitude != null) {
        createData.latitude = user.latitude;
        createData.longitude = user.longitude;
      }
      
      await wishApi.create(createData);
      showToast('心愿发布成功！', 'success');
      onSuccess?.();
      onClose();
    } catch (error) {
      showToast(error.response?.data?.error || '发布失败，请重试', 'error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2 className="modal-title">发布心愿</h2>
          <button className="modal-close" onClick={onClose}>&times;</button>
        </div>
        
        <form onSubmit={handleSubmit}>
          <div className="modal-body">
            <div className="form-group">
              <label className="form-label">心愿标题</label>
              <input
                type="text"
                className="form-input"
                placeholder="用一句话描述你的心愿..."
                value={formData.title}
                onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                maxLength={100}
              />
              <div className="char-count">{formData.title.length}/100</div>
            </div>
            
            <div className="form-group">
              <label className="form-label">详细描述</label>
              <textarea
                className="form-textarea"
                placeholder="详细描述一下你的心愿，让好心人更了解如何帮助你..."
                value={formData.description}
                onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                maxLength={1000}
              />
              <div className="char-count">{formData.description.length}/1000</div>
            </div>
            
            <div className="form-group">
              <label className="form-label">分类</label>
              <select
                className="form-select"
                value={formData.category}
                onChange={(e) => setFormData({ ...formData, category: e.target.value })}
              >
                {categories.map((cat) => (
                  <option key={cat} value={cat}>{cat}</option>
                ))}
              </select>
            </div>
            
            {user && user.latitude != null && (
              <div className="form-group">
                <label className="checkbox-label">
                  <input
                    type="checkbox"
                    checked={formData.useMyLocation}
                    onChange={(e) => setFormData({ ...formData, useMyLocation: e.target.checked })}
                  />
                  <span>使用我的位置（方便附近的人看到这个心愿）</span>
                </label>
              </div>
            )}
          </div>
          
          <div className="modal-footer">
            <button type="button" className="btn btn-outline" onClick={onClose}>
              取消
            </button>
            <button type="submit" className="btn btn-primary" disabled={loading}>
              {loading ? '发布中...' : '发布心愿'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

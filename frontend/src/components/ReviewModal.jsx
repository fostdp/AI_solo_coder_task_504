import { useState } from 'react';
import { reviewApi } from '../services/api';
import { useUser } from '../context/UserContext';
import { useToast } from './Toast';

export default function ReviewModal({ wish, onClose, onSuccess }) {
  const { user } = useUser();
  const { showToast } = useToast();
  const [rating, setRating] = useState(0);
  const [hoverRating, setHoverRating] = useState(0);
  const [comment, setComment] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    
    if (rating === 0) {
      showToast('请选择评分', 'error');
      return;
    }

    setLoading(true);
    try {
      await reviewApi.create({
        wish_id: wish.id,
        user_id: user.id,
        rating,
        comment,
      });
      showToast('评价成功！', 'success');
      onSuccess?.();
      onClose();
    } catch (error) {
      showToast(error.response?.data?.error || '评价失败', 'error');
    } finally {
      setLoading(false);
    }
  };

  const isPoster = wish.user_id === user?.id;
  const targetName = isPoster ? wish.fulfiller?.nickname : wish.poster?.nickname;

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2 className="modal-title">评价{targetName}</h2>
          <button className="modal-close" onClick={onClose}>&times;</button>
        </div>
        
        <form onSubmit={handleSubmit}>
          <div className="modal-body">
            <div className="form-group">
              <label className="form-label">评分</label>
              <div className="rating">
                {[1, 2, 3, 4, 5].map((star) => (
                  <span
                    key={star}
                    className={`star ${star <= (hoverRating || rating) ? 'filled' : ''}`}
                    onClick={() => setRating(star)}
                    onMouseEnter={() => setHoverRating(star)}
                    onMouseLeave={() => setHoverRating(0)}
                  >
                    ★
                  </span>
                ))}
              </div>
            </div>
            
            <div className="form-group">
              <label className="form-label">评价内容（可选）</label>
              <textarea
                className="form-textarea"
                placeholder="分享一下你的感受..."
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                maxLength={500}
              />
              <div className="char-count">{comment.length}/500</div>
            </div>
          </div>
          
          <div className="modal-footer">
            <button type="button" className="btn btn-outline" onClick={onClose}>
              取消
            </button>
            <button type="submit" className="btn btn-primary" disabled={loading}>
              {loading ? '提交中...' : '提交评价'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

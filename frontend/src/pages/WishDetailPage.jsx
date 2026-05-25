import { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { wishApi } from '../services/api';
import { useUser } from '../context/UserContext';
import { useToast } from '../components/Toast';
import ReviewModal from '../components/ReviewModal';
import { formatTime, getStatusText, getInitials } from '../utils/helpers';

export default function WishDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useUser();
  const { showToast } = useToast();
  const [wish, setWish] = useState(null);
  const [loading, setLoading] = useState(true);
  const [showReviewModal, setShowReviewModal] = useState(false);
  const [uploadFile, setUploadFile] = useState(null);
  const [uploadPreview, setUploadPreview] = useState(null);
  const [completing, setCompleting] = useState(false);
  const [matching, setMatching] = useState(false);
  const fileInputRef = useRef(null);

  const loadWish = async () => {
    setLoading(true);
    try {
      const response = await wishApi.getById(id);
      setWish(response.data);
    } catch (error) {
      showToast('心愿不存在', 'error');
      navigate('/');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (user) {
      loadWish();
    }
  }, [id, user]);

  const handleMatch = async () => {
    if (!wish || !user) return;
    
    setMatching(true);
    try {
      await wishApi.match(wish.id, user.id);
      showToast('认领成功！快去完成这个心愿吧', 'success');
      loadWish();
    } catch (error) {
      showToast(error.response?.data?.error || '认领失败', 'error');
    } finally {
      setMatching(false);
    }
  };

  const handleFileSelect = (e) => {
    const file = e.target.files?.[0];
    if (file) {
      if (file.size > 5 * 1024 * 1024) {
        showToast('图片大小不能超过5MB', 'error');
        return;
      }
      setUploadFile(file);
      const reader = new FileReader();
      reader.onloadend = () => {
        setUploadPreview(reader.result);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleComplete = async () => {
    if (!wish || !user || !uploadFile) return;
    
    setCompleting(true);
    try {
      await wishApi.complete(wish.id, user.id, uploadFile);
      showToast('提交成功！可以评价对方或直接关闭心愿', 'success');
      setUploadFile(null);
      setUploadPreview(null);
      loadWish();
    } catch (error) {
      showToast(error.response?.data?.error || '提交失败', 'error');
    } finally {
      setCompleting(false);
    }
  };

  const handleClose = async () => {
    if (!wish || !user) return;
    
    try {
      await wishApi.close(wish.id, user.id);
      showToast('心愿已关闭', 'success');
      loadWish();
    } catch (error) {
      showToast(error.response?.data?.error || '操作失败', 'error');
    }
  };

  if (loading || !wish) {
    return (
      <div className="loading">
        <div className="spinner" />
      </div>
    );
  }

  const isPoster = wish.user_id === user?.id;
  const isFulfiller = wish.matched_user_id === user?.id;
  const hasReviewed = wish.reviews?.some(r => r.reviewer_id === user?.id);
  const canReview = (wish.status === 'completed' || wish.status === 'closed') && 
                    (isPoster || isFulfiller) && 
                    !hasReviewed;
  const isExpired = wish.is_expired;

  return (
    <div className="main-content">
      <button 
        className="btn btn-outline" 
        onClick={() => navigate(-1)}
        style={{ marginBottom: '20px' }}
      >
        ← 返回
      </button>

      <div className="wish-detail">
        <div className="wish-detail-header">
          <span className="wish-detail-category">{wish.category || '其他'}</span>
          <h1 className="wish-detail-title">{wish.title}</h1>
          <div className="wish-detail-meta">
            <span>状态：{isExpired ? '已过期' : getStatusText(wish.status)}</span>
            <span>发布于 {formatTime(wish.created_at)}</span>
          </div>
        </div>

        <div className="wish-detail-body">
          <p className="wish-detail-desc">{wish.description}</p>

          {(wish.poster || wish.fulfiller) && (
            <div className="participants">
              {wish.poster && (
                <div className="participant-card">
                  <div 
                    className="avatar" 
                    style={{ backgroundColor: wish.poster.avatar_color }}
                  >
                    {getInitials(wish.poster.nickname)}
                  </div>
                  <div>
                    <div className="participant-role">心愿发布者</div>
                    <div className="participant-name">{wish.poster.nickname}</div>
                  </div>
                </div>
              )}
              {wish.fulfiller && (
                <div className="participant-card">
                  <div 
                    className="avatar" 
                    style={{ backgroundColor: wish.fulfiller.avatar_color }}
                  >
                    {getInitials(wish.fulfiller.nickname)}
                  </div>
                  <div>
                    <div className="participant-role">心愿实现者</div>
                    <div className="participant-name">{wish.fulfiller.nickname}</div>
                  </div>
                </div>
              )}
            </div>
          )}

          {wish.completed_proof && (
            <div className="proof-section">
              <div className="proof-title">完成凭证</div>
              <img 
                src={wish.completed_proof} 
                alt="完成凭证" 
                className="proof-image"
              />
            </div>
          )}

          {wish.reviews && wish.reviews.length > 0 && (
            <div className="reviews-section">
              <div className="reviews-title">评价</div>
              {wish.reviews.map((review) => (
                <div key={review.id} className="review-card">
                  <div className="review-header">
                    <div 
                      className="avatar" 
                      style={{ backgroundColor: review.reviewer_color }}
                    >
                      {getInitials(review.reviewer_name)}
                    </div>
                    <div>
                      <div className="participant-name">{review.reviewer_name}</div>
                      <div className="review-rating">
                        {'★'.repeat(review.rating)}{'☆'.repeat(5 - review.rating)}
                      </div>
                    </div>
                  </div>
                  {review.comment && (
                    <p className="review-comment">{review.comment}</p>
                  )}
                  <div className="review-time">{formatTime(review.created_at)}</div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="wish-actions">
          {wish.status === 'open' && !isPoster && !isExpired && (
            <button 
              className="btn btn-primary" 
              onClick={handleMatch}
              disabled={matching}
            >
              {matching ? '认领中...' : '❤️ 我来帮TA'}
            </button>
          )}
          {wish.status === 'open' && !isPoster && isExpired && (
            <div className="empty-state" style={{ padding: '20px', textAlign: 'left' }}>
              <div className="empty-icon" style={{ fontSize: '32px', marginBottom: '8px' }}>⏰</div>
              <div className="empty-title" style={{ fontSize: '16px', marginBottom: '4px', color: 'var(--text-secondary)' }}>该心愿已过期</div>
              <div className="empty-desc" style={{ fontSize: '14px', opacity: 0.8 }}>心愿发布超过7天未被认领，已自动过期</div>
            </div>
          )}

          {wish.status === 'matched' && isFulfiller && (
            <>
              <input
                type="file"
                ref={fileInputRef}
                style={{ display: 'none' }}
                accept="image/*"
                onChange={handleFileSelect}
              />
              {uploadPreview ? (
                <div className="upload-preview">
                  <img src={uploadPreview} alt="预览" />
                  <button 
                    className="upload-remove"
                    onClick={() => { setUploadFile(null); setUploadPreview(null); }}
                  >
                    ×
                  </button>
                </div>
              ) : (
                <div 
                  className="upload-area"
                  onClick={() => fileInputRef.current?.click()}
                >
                  <div className="upload-icon">📷</div>
                  <div className="upload-text">点击上传完成凭证</div>
                </div>
              )}
              {uploadFile && (
                <button 
                  className="btn btn-primary" 
                  onClick={handleComplete}
                  disabled={completing}
                >
                  {completing ? '提交中...' : '提交完成'}
                </button>
              )}
            </>
          )}

          {wish.status === 'completed' && isPoster && (
            <>
              {canReview && (
                <button 
                  className="btn btn-primary" 
                  onClick={() => setShowReviewModal(true)}
                >
                  ⭐ 评价实现者
                </button>
              )}
              <button 
                className="btn btn-outline" 
                onClick={handleClose}
              >
                确认完成并关闭
              </button>
            </>
          )}

          {wish.status === 'completed' && isFulfiller && (
            <>
              {canReview && (
                <button 
                  className="btn btn-primary" 
                  onClick={() => setShowReviewModal(true)}
                >
                  ⭐ 评价发布者
                </button>
              )}
              <button 
                className="btn btn-outline" 
                onClick={handleClose}
              >
                确认完成并关闭
              </button>
            </>
          )}
        </div>
      </div>

      {showReviewModal && (
        <ReviewModal 
          wish={wish}
          onClose={() => setShowReviewModal(false)}
          onSuccess={loadWish}
        />
      )}
    </div>
  );
}

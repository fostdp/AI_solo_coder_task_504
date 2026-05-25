import { useNavigate } from 'react-router-dom';
import { formatTime, getInitials, getStatusText } from '../utils/helpers';

export default function WishCard({ wish }) {
  const navigate = useNavigate();

  return (
    <div 
      className="wish-card" 
      onClick={() => navigate(`/wish/${wish.id}`)}
    >
      <div className="wish-card-header">
        <span className={`wish-category ${wish.category}`}>
          {wish.category || '其他'}
        </span>
        <span className={`status-badge ${wish.status}`}>
          {getStatusText(wish.status)}
        </span>
      </div>
      
      <h3 className="wish-card-title">{wish.title}</h3>
      
      <p className="wish-card-desc">{wish.description}</p>
      
      <div className="wish-card-footer">
        <div className="wish-author">
          <div 
            className="avatar" 
            style={{ backgroundColor: wish.poster?.avatar_color || '#ccc' }}
          >
            {getInitials(wish.poster?.nickname)}
          </div>
          <span className="wish-author-name">{wish.poster?.nickname}</span>
        </div>
        <div className="wish-card-meta">
          {wish.distance != null && (
            <span className="wish-distance">📍 {wish.distance <= 1 ? `${Math.round(wish.distance * 1000)}m` : `${wish.distance}km`}</span>
          )}
          <span className="wish-time">{formatTime(wish.created_at)}</span>
        </div>
      </div>
    </div>
  );
}

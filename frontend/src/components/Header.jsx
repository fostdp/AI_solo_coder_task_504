import { NavLink } from 'react-router-dom';
import { useUser } from '../context/UserContext';
import { getInitials } from '../utils/helpers';

export default function Header() {
  const { user } = useUser();

  return (
    <header className="header">
      <div className="header-content">
        <NavLink to="/" className="logo">
          <span className="logo-icon">❤️</span>
          <span className="logo-text">心愿墙</span>
        </NavLink>
        
        <nav className="nav">
          <NavLink to="/" className="nav-link" end>
            首页
          </NavLink>
          <NavLink to="/my-wishes" className="nav-link">
            我的心愿
          </NavLink>
        </nav>
        
        {user && (
          <div className="user-info">
            <div 
              className="avatar" 
              style={{ backgroundColor: user.avatar_color }}
            >
              {getInitials(user.nickname)}
            </div>
            <span className="user-nickname">{user.nickname}</span>
          </div>
        )}
      </div>
    </header>
  );
}

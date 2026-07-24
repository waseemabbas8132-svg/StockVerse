import { useState } from 'react';
import ProfileDrawer from './profile/ProfileDrawer';
import NotificationBell from './NotificationBell';
import { useAuth } from '../context/AuthContext';

export default function ContributorHeader({ onUploadClick, onProfileClick }) {
  const { user } = useAuth();
  const [profileOpen, setProfileOpen] = useState(false);

  return (
    <>
      <header className="top-header">
        <div className="header-inner">
          <div className="logo">
            <img src="/src/assets/image/header_logo.jpg" alt="Shutterstock" />
          </div>
          <div className="header-actions">
            <a className="earnings-link" href="#earnings">
              UNPAID EARNINGS: $0.00
            </a>
            <button className="upload-btn" type="button" onClick={onUploadClick}>
              Upload
            </button>
            <NotificationBell />
            <img
              className="profile-img"
              src={user?.avatar_url || '/assets/image/profile-img.jpg'}
              alt="Profile"
              onClick={() => {
                onProfileClick?.();
                setProfileOpen(true);
              }}
            />
          </div>
        </div>
      </header>

      <ProfileDrawer open={profileOpen} onClose={() => setProfileOpen(false)} />
    </>
  );
}

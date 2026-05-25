import { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { userApi } from '../services/api';

const UserContext = createContext();

const STORAGE_KEY = 'wish_wall_user';

function getCurrentPosition() {
  return new Promise((resolve) => {
    if (!('geolocation' in navigator)) {
      resolve(null);
      return;
    }
    
    navigator.geolocation.getCurrentPosition(
      (position) => {
        resolve({
          latitude: position.coords.latitude,
          longitude: position.coords.longitude
        });
      },
      (error) => {
        console.warn('Geolocation error:', error);
        resolve(null);
      },
      { enableHighAccuracy: false, timeout: 5000, maximumAge: 60000 }
    );
  });
}

export function UserProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  const ensureUser = useCallback(async () => {
    const stored = localStorage.getItem(STORAGE_KEY);
    
    if (stored) {
      try {
        const parsed = JSON.parse(stored);
        setUser(parsed);
        setLoading(false);
        return parsed;
      } catch (e) {
        localStorage.removeItem(STORAGE_KEY);
      }
    }

    try {
      const location = await getCurrentPosition();
      const response = await userApi.register(location || {});
      const newUser = response.data;
      localStorage.setItem(STORAGE_KEY, JSON.stringify(newUser));
      setUser(newUser);
      setLoading(false);
      return newUser;
    } catch (error) {
      console.error('Failed to register user:', error);
      setLoading(false);
      return null;
    }
  }, []);

  const updateNickname = useCallback(async (nickname) => {
    if (!user) return;
    
    try {
      const response = await userApi.updateNickname(user.id, nickname);
      const updatedUser = { ...user, nickname: response.data.nickname };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(updatedUser));
      setUser(updatedUser);
      return true;
    } catch (error) {
      console.error('Failed to update nickname:', error);
      return false;
    }
  }, [user]);

  const updateLocation = useCallback(async () => {
    if (!user) return null;
    
    try {
      const location = await getCurrentPosition();
      if (!location) return null;
      
      const response = await userApi.updateLocation(user.id, location.latitude, location.longitude);
      const updatedUser = { 
        ...user, 
        latitude: response.data.latitude,
        longitude: response.data.longitude
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(updatedUser));
      setUser(updatedUser);
      return location;
    } catch (error) {
      console.error('Failed to update location:', error);
      return null;
    }
  }, [user]);

  useEffect(() => {
    ensureUser();
  }, [ensureUser]);

  return (
    <UserContext.Provider value={{ user, loading, ensureUser, updateNickname, updateLocation }}>
      {children}
    </UserContext.Provider>
  );
}

export function useUser() {
  return useContext(UserContext);
}

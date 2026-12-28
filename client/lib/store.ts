import { create } from 'zustand';
import { disconnectSocket } from './socket';

export interface User {
  id: string;
  email: string;
  name: string;
  role: 'CUSTOMER' | 'HANDYMAN';
  phone?: string;
  avatar?: string;
  latitude?: number;
  longitude?: number;
  address?: string;
  bio?: string;
  serviceCategories?: string[];
  rating?: number;
  ratingCount?: number;
  customerScore?: number | null;
  customerScoreCount?: number;
  totalJobs?: number;
  isAvailable?: boolean;
  termsVersion?: string | null;
}

interface AuthStore {
  user: User | null;
  token: string | null;
  authReady: boolean;
  setAuth: (user: User, token: string) => void;
  setAuthReady: (ready: boolean) => void;
  clearAuth: () => void;
  updateUser: (user: Partial<User>) => void;
}

export const useAuthStore = create<AuthStore>((set) => ({
  user: null,
  token: null,
  authReady: false,
  setAuth: (user, token) => {
    localStorage.setItem('token', token);
    localStorage.setItem('user', JSON.stringify(user));
    set({ user, token, authReady: true });
  },
  setAuthReady: (authReady) => set({ authReady }),
  clearAuth: () => {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    disconnectSocket();
    set({ user: null, token: null, authReady: true });
  },
  updateUser: (updates) =>
    set((state) => {
      if (!state.user) return { user: null };
      const user = { ...state.user, ...updates };
      localStorage.setItem('user', JSON.stringify(user));
      return { user };
    }),
}));



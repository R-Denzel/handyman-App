import { create } from 'zustand';
import { disconnectSocket } from './socket';

interface User {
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
  totalJobs?: number;
  isAvailable?: boolean;
}

interface AuthStore {
  user: User | null;
  token: string | null;
  setAuth: (user: User, token: string) => void;
  clearAuth: () => void;
  updateUser: (user: Partial<User>) => void;
}

export const useAuthStore = create<AuthStore>((set) => ({
  user: null,
  token: null,
  setAuth: (user, token) => {
    localStorage.setItem('token', token);
    set({ user, token });
  },
  clearAuth: () => {
    localStorage.removeItem('token');
    disconnectSocket();
    set({ user: null, token: null });
  },
  updateUser: (updates) =>
    set((state) => ({
      user: state.user ? { ...state.user, ...updates } : null,
    })),
}));



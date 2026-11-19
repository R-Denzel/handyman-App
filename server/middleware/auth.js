import jwt from 'jsonwebtoken';
import prisma from '../config/database.js';
import { validSession } from '../services/tokens.js';

export const authenticate = async (req, res, next) => {
  try {
    const token = req.headers.authorization?.replace('Bearer ', '');
    
    if (!token) {
      return res.status(401).json({ error: 'Authentication required' });
    }
    
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const user = await prisma.user.findUnique({
      where: { id: decoded.userId },
      select: {
        id: true,
        password: true,
        email: true,
        name: true,
        role: true,
        phone: true,
        avatar: true,
        latitude: true,
        longitude: true,
        address: true,
        bio: true,
        serviceCategories: true,
        rating: true,
        totalJobs: true,
        isAvailable: true,
      },
    });
    
    if (!user || !validSession(decoded, user.password)) {
      return res.status(401).json({ error: 'User not found' });
    }
    
    const { password, ...safeUser } = user;
    req.user = safeUser;
    next();
  } catch (error) {
    return res.status(401).json({ error: 'Invalid token' });
  }
};

export const authorize = (...roles) => {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Authentication required' });
    }
    
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({ error: 'Insufficient permissions' });
    }
    
    next();
  };
};



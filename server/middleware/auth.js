import jwt from 'jsonwebtoken';
import prisma from '../config/database.js';
import { TERMS_VERSION } from '../config/legal.js';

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
        ratingCount: true,
        customerScore: true,
        customerScoreCount: true,
        totalJobs: true,
        isAvailable: true,
        termsVersion: true,
        aiSuggestions: true,
        deletedAt: true,
      },
    });
    
    if (!user || user.deletedAt) {
      return res.status(401).json({ error: 'User not found' });
    }
    
    const { deletedAt: _, ...activeUser } = user;
    req.user = activeUser;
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

// People must agree to the current terms before posting anything others can see.
export const requireTerms = (req, res, next) => {
  if (req.user?.termsVersion !== TERMS_VERSION) {
    return res.status(403).json({ code: 'TERMS_REQUIRED', error: 'Please reload HandyMan and agree to the terms first.' });
  }
  next();
};

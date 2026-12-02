import { ActivityLog } from '../models/index.js';

export async function logAudit({ user, action, resource, resourceId = '', details = '', req = null }) {
  try {
    await ActivityLog.create({
      userId: user?._id || user?.id || null,
      userName: user?.fullName || 'System',
      role: user?.role || 'system',
      action,
      resource,
      resourceId: resourceId ? String(resourceId) : '',
      details,
      ip: req?.ip || '',
    });
  } catch (err) {
    console.warn('Audit log write failed:', err.message);
  }
}

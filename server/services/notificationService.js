import { Notification, User } from '../models/index.js';
import { sendEmail } from './emailService.js';

let ioInstance = null;

export function setSocketIO(io) {
  ioInstance = io;
}

export function getSocketIO() {
  return ioInstance;
}

export async function notifyUsers({ userIds = [], role = null, title, message, type = 'general', link = '', emailSubject = '' }) {
  try {
    let targetIds = [...new Set(userIds.filter(Boolean).map(String))];
    if (role && targetIds.length === 0) {
      const users = await User.find({ role, isActive: true }).select('_id email fullName').lean();
      targetIds = users.map((u) => String(u._id));
    }

    if (targetIds.length === 0) return [];

    const docs = targetIds.map((uid) => ({
      userId: uid,
      title,
      message,
      type,
      link,
      isRead: false,
    }));

    const created = await Notification.create(docs);

    if (ioInstance) {
      for (const notif of created) {
        ioInstance.to(`user:${String(notif.userId)}`).emit('notification:new', notif);
      }
    }

    if (emailSubject) {
      const recipients = await User.find({ _id: { $in: targetIds } }).select('email').lean();
      for (const r of recipients) {
        if (r.email) {
          sendEmail({
            to: r.email,
            subject: emailSubject,
            text: `${title}\n\n${message}`,
          }).catch(() => {});
        }
      }
    }

    return created;
  } catch (err) {
    console.warn('Notification dispatch error:', err.message);
    return [];
  }
}

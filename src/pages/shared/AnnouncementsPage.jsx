import { useEffect, useState } from 'react';
import PortalLayout from '../../components/PortalLayout.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import api from '../../services/api.js';

export default function AnnouncementsPage() {
  const { user, notifications, markNotificationRead, markAllRead } = useAuth();
  const [announcements, setAnnouncements] = useState([]);
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [category, setCategory] = useState('academic');
  const [targetRole, setTargetRole] = useState('all');
  const [isPublic, setIsPublic] = useState(false);
  const [saving, setSaving] = useState(false);

  const load = () => {
    api.get('/announcements').then((res) => setAnnouncements(res.data || []));
  };

  useEffect(() => {
    load();
  }, []);

  const handlePublish = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.post('/announcements', { title, content, category, isPublic, targetRole });
      setTitle('');
      setContent('');
      load();
    } finally {
      setSaving(false);
    }
  };

  return (
    <PortalLayout title="Announcements & Notifications" breadcrumb="Portal / Communications">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 space-y-6">
          {(user?.role === 'admin' || user?.role === 'teacher') && (
            <form onSubmit={handlePublish} className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
              <h2 className="font-serif text-lg font-bold text-[#0A5C36]">Publish Announcement</h2>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Announcement headline"
                  className="px-3 py-2 text-sm border border-slate-300 rounded-md"
                />
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
                >
                  <option value="academic">Academic</option>
                  <option value="event">Event</option>
                  <option value="admissions">Admissions</option>
                  <option value="holiday">Holiday</option>
                  <option value="general">General</option>
                </select>
                <select
                  value={targetRole}
                  onChange={(e) => setTargetRole(e.target.value)}
                  className="px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
                >
                  <option value="all">All Portal Users</option>
                  <option value="parent">Parents &amp; Guardians</option>
                  <option value="student">Students Only</option>
                  <option value="teacher">Teachers Only</option>
                </select>
              </div>
              <textarea
                rows={3}
                required
                value={content}
                onChange={(e) => setContent(e.target.value)}
                placeholder="Write announcement details..."
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
              />
              <div className="flex items-center justify-between">
                {user?.role === 'admin' ? (
                  <label className="inline-flex items-center gap-2 text-xs text-slate-700">
                    <input
                      type="checkbox"
                      checked={isPublic}
                      onChange={(e) => setIsPublic(e.target.checked)}
                    />
                    Show on public school website
                  </label>
                ) : (
                  <span />
                )}
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 text-xs font-semibold bg-[#0A5C36] text-white rounded-md"
                >
                  {saving ? 'Publishing...' : 'Publish'}
                </button>
              </div>
            </form>
          )}

          <div className="bg-white border border-slate-200 rounded-lg divide-y divide-slate-200">
            <div className="px-6 py-4">
              <h2 className="font-serif text-lg font-bold text-slate-900">School Announcements</h2>
            </div>
            {announcements.length === 0 ? (
              <p className="p-6 text-sm text-slate-500">No announcements posted yet.</p>
            ) : (
              announcements.map((a) => (
                <article key={a._id} className="p-6 space-y-1.5">
                  <p className="text-xs text-slate-500 capitalize">
                    {a.category} {a.eventDate ? `· ${a.eventDate}` : ''}
                  </p>
                  <h3 className="font-serif text-lg font-bold text-slate-900">{a.title}</h3>
                  <p className="text-sm text-slate-600 leading-relaxed">{a.content}</p>
                </article>
              ))
            )}
          </div>
        </div>

        <aside className="lg:col-span-5 bg-white border border-slate-200 rounded-lg overflow-hidden self-start">
          <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
            <h2 className="font-serif text-lg font-bold text-slate-900">Notification History</h2>
            <button
              type="button"
              onClick={markAllRead}
              className="text-xs font-semibold text-[#0B7A4B] hover:underline"
            >
              Mark all read
            </button>
          </div>
          <div className="divide-y divide-slate-100 max-h-[540px] overflow-y-auto">
            {notifications.length === 0 ? (
              <p className="p-6 text-sm text-slate-500">No notifications yet.</p>
            ) : (
              notifications.map((n) => (
                <div
                  key={n._id}
                  onClick={() => !n.isRead && markNotificationRead(n._id)}
                  className={`p-4 cursor-pointer ${n.isRead ? 'bg-white' : 'bg-[#F3F8F4]'}`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-slate-900">{n.title}</p>
                    {!n.isRead && <span className="text-[11px] font-semibold text-[#0B7A4B]">Unread</span>}
                  </div>
                  <p className="text-xs text-slate-600 mt-1">{n.message}</p>
                </div>
              ))
            )}
          </div>
        </aside>
      </div>
    </PortalLayout>
  );
}

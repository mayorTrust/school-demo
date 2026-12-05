import { useState } from 'react';
import PortalLayout from '../../components/PortalLayout.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import api from '../../services/api.js';

export default function StudentProfile() {
  const { user, profile, refreshUser } = useAuth();
  const [form, setForm] = useState({
    fullName: user?.fullName || '',
    phone: user?.phone || '',
    address: profile?.address || '',
  });
  const [avatarFile, setAvatarFile] = useState(null);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState('');

  const [pwForm, setPwForm] = useState({ currentPassword: '', newPassword: '' });
  const [pwMsg, setPwMsg] = useState('');
  const [pwErr, setPwErr] = useState('');

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setSaving(true);
    setMsg('');
    try {
      const fd = new FormData();
      fd.append('fullName', form.fullName);
      fd.append('phone', form.phone);
      fd.append('address', form.address);
      if (avatarFile) fd.append('avatar', avatarFile);

      await api.put('/auth/profile', fd, { headers: { 'Content-Type': 'multipart/form-data' } });
      await refreshUser();
      setMsg('Profile updated successfully.');
    } catch (err) {
      setMsg(err.response?.data?.error || 'Unable to update profile');
    } finally {
      setSaving(false);
    }
  };

  const handlePasswordChange = async (e) => {
    e.preventDefault();
    setPwMsg('');
    setPwErr('');
    try {
      await api.put('/auth/password', pwForm);
      setPwMsg('Password changed successfully.');
      setPwForm({ currentPassword: '', newPassword: '' });
    } catch (err) {
      setPwErr(err.response?.data?.error || 'Unable to change password');
    }
  };

  return (
    <PortalLayout title="My Profile & Account Settings" breadcrumb="Portal / Account">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-lg p-6 space-y-4">
          <div className="flex items-center gap-4">
            <div className="w-16 h-16 rounded-full bg-[#0A5C36] text-white flex items-center justify-center font-serif text-2xl font-bold overflow-hidden shrink-0">
              {user?.avatarUrl ? (
                <img src={user.avatarUrl} alt={user.fullName} className="w-full h-full object-cover" />
              ) : (
                user?.fullName?.slice(0, 1) || 'U'
              )}
            </div>
            <div>
              <h2 className="font-serif text-xl font-bold text-slate-900">{user?.fullName}</h2>
              <p className="text-xs font-mono text-slate-500 mt-0.5">
                {profile?.studentId || profile?.staffId || profile?.parentId || user?.role?.toUpperCase()}
              </p>
              <p className="text-xs text-slate-600 mt-0.5">{user?.email}</p>
            </div>
          </div>

          {user?.role === 'student' && profile && (
            <dl className="pt-4 border-t border-slate-200 grid grid-cols-2 gap-3 text-sm">
              <div>
                <dt className="text-xs text-slate-500">Class &amp; Arm</dt>
                <dd className="font-semibold text-slate-900 mt-0.5">
                  {profile.classId?.name} {profile.armId?.name || ''}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Date of Admission</dt>
                <dd className="font-mono text-slate-900 mt-0.5">{profile.admissionDate || '—'}</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Academic Session</dt>
                <dd className="font-semibold text-slate-900 mt-0.5">{profile.sessionId?.name || '2026/2027'}</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Current Term</dt>
                <dd className="font-semibold text-slate-900 mt-0.5">{profile.currentTermId?.name || 'First Term'}</dd>
              </div>
              <div className="col-span-2">
                <dt className="text-xs text-slate-500">Guardian Contact</dt>
                <dd className="text-slate-900 mt-0.5">
                  {profile.guardianName || '—'} {profile.guardianPhone ? `· ${profile.guardianPhone}` : ''}
                </dd>
              </div>
            </dl>
          )}
          {user?.role === 'parent' && profile && (
            <dl className="pt-4 border-t border-slate-200 grid grid-cols-2 gap-3 text-sm">
              <div>
                <dt className="text-xs text-slate-500">Relationship</dt>
                <dd className="font-semibold text-slate-900 mt-0.5">{profile.relationship || 'Parent / Guardian'}</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Phone</dt>
                <dd className="font-mono text-slate-900 mt-0.5">{profile.phone || user?.phone || '—'}</dd>
              </div>
              <div className="col-span-2">
                <dt className="text-xs text-slate-500">Linked Ward(s)</dt>
                <dd className="text-slate-900 mt-1 space-y-1">
                  {(profile.children || []).length === 0 ? (
                    <span className="text-slate-500">No wards linked yet</span>
                  ) : (
                    (profile.children || []).map((child) => (
                      <div key={child._id} className="text-xs font-medium">
                        {child.fullName}{' '}
                        <span className="font-mono text-slate-500">
                          ({child.studentId} · {child.classId?.name || ''} {child.armId?.name || ''})
                        </span>
                      </div>
                    ))
                  )}
                </dd>
              </div>
            </dl>
          )}
        </div>

        <div className="lg:col-span-7 space-y-6">
          <form onSubmit={handleSaveProfile} className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
            <h3 className="font-serif text-lg font-bold text-slate-900">Edit Personal Information</h3>
            {msg && <p className="text-xs font-medium text-emerald-700 bg-emerald-50 p-2.5 rounded">{msg}</p>}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Full Name</label>
                <input
                  type="text"
                  required
                  value={form.fullName}
                  onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Phone Number</label>
                <input
                  type="tel"
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                />
              </div>
            </div>

            {(user?.role === 'student' || user?.role === 'parent') && (
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Home Address</label>
                <input
                  type="text"
                  value={form.address}
                  onChange={(e) => setForm({ ...form, address: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Update Profile Photograph</label>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={(e) => setAvatarFile(e.target.files?.[0] || null)}
                className="text-xs text-slate-600"
              />
            </div>

            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 text-sm font-semibold text-white bg-[#0A5C36] hover:bg-[#0E7344] rounded-md"
            >
              {saving ? 'Saving...' : 'Save Changes'}
            </button>
          </form>

          <form onSubmit={handlePasswordChange} className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
            <h3 className="font-serif text-lg font-bold text-slate-900">Change Account Password</h3>
            {pwMsg && <p className="text-xs font-medium text-emerald-700 bg-emerald-50 p-2.5 rounded">{pwMsg}</p>}
            {pwErr && <p className="text-xs font-medium text-rose-700 bg-rose-50 p-2.5 rounded">{pwErr}</p>}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {!user?.isDemo && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Current Password</label>
                  <input
                    type="password"
                    required
                    value={pwForm.currentPassword}
                    onChange={(e) => setPwForm({ ...pwForm, currentPassword: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                  />
                </div>
              )}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">New Password (min. 8 chars)</label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={pwForm.newPassword}
                  onChange={(e) => setPwForm({ ...pwForm, newPassword: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                />
              </div>
            </div>

            <button
              type="submit"
              className="px-5 py-2 text-sm font-semibold border border-slate-300 text-slate-800 hover:bg-slate-50 rounded-md"
            >
              Update Password
            </button>
          </form>
        </div>
      </div>
    </PortalLayout>
  );
}

'use client';

import React, { useState } from 'react';
import { Loader2, LogOut, Save, Shield, User, X } from 'lucide-react';
import { useAuth, UserProfile } from '@/contexts/AuthContext';

interface ProfileModalProps {
  isOpen: boolean;
  onClose: () => void;
}

function ProfileFormBody({
  email,
  userId,
  profile,
  onClose,
  updateProfile,
  updatePassword,
  signOut,
}: {
  email: string;
  userId: string;
  profile: UserProfile | null;
  onClose: () => void;
  updateProfile: (patch: {
    full_name?: string;
    creator_handle?: string;
  }) => Promise<void>;
  updatePassword: (newPassword: string) => Promise<void>;
  signOut: () => Promise<void>;
}) {
  const [fullName, setFullName] = useState(profile?.full_name || '');
  const [creatorHandle, setCreatorHandle] = useState(
    profile?.creator_handle || ''
  );
  const [newPassword, setNewPassword] = useState('');
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setMessage(null);
    setError(null);
    try {
      await updateProfile({
        full_name: fullName.trim(),
        creator_handle: creatorHandle.trim(),
      });
      if (newPassword.trim()) {
        await updatePassword(newPassword.trim());
        setNewPassword('');
      }
      setMessage('Profile updated successfully.');
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to update profile.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleSignOut = async () => {
    await signOut();
    onClose();
  };

  return (
    <div className="w-full max-w-md rounded-2xl border border-zinc-800 bg-zinc-900 p-6 shadow-2xl space-y-5">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-violet-500/20 border border-violet-500/30 text-violet-300">
            <User className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-sm font-semibold text-white">Creator Profile</h2>
            <p className="text-[11px] text-zinc-400">
              {email || 'Local Studio Mode'}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close profile"
          className="rounded-lg p-1 text-zinc-400 hover:bg-zinc-800 hover:text-white cursor-pointer"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {message && (
        <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-200">
          {message}
        </div>
      )}
      {error && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
          {error}
        </div>
      )}

      <form onSubmit={handleSaveProfile} className="space-y-3.5 text-xs">
        <label className="block space-y-1">
          <span className="text-zinc-400">Full Name</span>
          <input
            type="text"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-zinc-100 focus:border-violet-500 focus:outline-none"
          />
        </label>

        <label className="block space-y-1">
          <span className="text-zinc-400">Creator Handle</span>
          <input
            type="text"
            value={creatorHandle}
            onChange={(e) => setCreatorHandle(e.target.value)}
            placeholder="@creatorhandle"
            className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-zinc-100 focus:border-violet-500 focus:outline-none"
          />
        </label>

        <label className="block space-y-1">
          <span className="text-zinc-400">Change Password (optional)</span>
          <input
            type="password"
            minLength={6}
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            placeholder="Leave blank to keep current password"
            className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-zinc-100 focus:border-violet-500 focus:outline-none"
          />
        </label>

        <div className="rounded-xl border border-zinc-800 bg-zinc-950/70 px-3 py-2 flex items-center gap-2 text-[11px] text-zinc-400">
          <Shield className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
          <span className="truncate">
            Storage Namespace: {userId || 'local_dev_user'}
          </span>
        </div>

        <div className="flex items-center justify-between gap-2 pt-2">
          <button
            type="button"
            onClick={handleSignOut}
            className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/40 bg-rose-500/10 px-3.5 py-2 font-medium text-rose-300 hover:bg-rose-500/20 cursor-pointer"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign Out
          </button>

          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-1.5 rounded-xl bg-violet-600 px-4 py-2 font-medium text-white hover:bg-violet-500 disabled:opacity-50 cursor-pointer"
          >
            {saving ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Save className="h-3.5 w-3.5" />
            )}
            Save Profile
          </button>
        </div>
      </form>
    </div>
  );
}

export function ProfileModal({ isOpen, onClose }: ProfileModalProps) {
  const { user, profile, updateProfile, updatePassword, signOut } = useAuth();

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <ProfileFormBody
        key={`${user?.id || 'local'}_${profile?.full_name || ''}`}
        email={user?.email || ''}
        userId={user?.id || ''}
        profile={profile}
        onClose={onClose}
        updateProfile={updateProfile}
        updatePassword={updatePassword}
        signOut={signOut}
      />
    </div>
  );
}

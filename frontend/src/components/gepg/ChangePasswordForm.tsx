// ┌──────────────────────────────────────────────────────────────────────────┐
// │ ALHAMDULLILAH - KASSAM MUSTAPHA - 01/12/2026
// │ Change password form, shown in the Password tab of the profile page
// └──────────────────────────────────────────────────────────────────────────┘

import { useState } from 'react';
import { EyeIcon, EyeCloseIcon } from '../../icons/EyeIcons';
import Label from '../form/Label';
import Input from '../form/input/InputField';
import Button from '../ui/button/Button';
import { gepgAuthApi } from '../../api/gepgAuth';
import { toast } from '../tpfcs/Toast';
import { gepgErrorMessage } from '../../utils/gepgError';

// Defined OUTSIDE the page component to prevent remount on every keystroke
interface PasswordInputProps {
  label: string;
  value: string;
  onChange: (v: string) => void;
  show: boolean;
  onToggle: () => void;
  placeholder: string;
}

function PasswordInput({ label, value, onChange, show, onToggle, placeholder }: PasswordInputProps) {
  return (
    <div>
      <Label>
        {label} <span className="text-red-500">*</span>
      </Label>
      <div className="relative">
        <Input
          type={show ? 'text' : 'password'}
          placeholder={placeholder}
          value={value}
          onChange={(e) => onChange(e.target.value)}
        />
        <span onClick={onToggle} className="absolute z-30 -translate-y-1/2 cursor-pointer right-4 top-1/2">
          {show ? (
            <EyeIcon className="fill-gray-500 dark:fill-gray-400 size-5" />
          ) : (
            <EyeCloseIcon className="fill-gray-500 dark:fill-gray-400 size-5" />
          )}
        </span>
      </div>
    </div>
  );
}

export default function ChangePasswordForm() {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const passwordRules = [
    { label: 'At least 8 characters', ok: newPassword.length >= 8 },
    { label: 'Contains uppercase letter', ok: /[A-Z]/.test(newPassword) },
    { label: 'Contains lowercase letter', ok: /[a-z]/.test(newPassword) },
    { label: 'Contains a number', ok: /\d/.test(newPassword) },
    { label: 'Different from the current password', ok: newPassword.length > 0 && newPassword !== currentPassword },
    { label: 'Passwords match', ok: newPassword === confirmPassword && confirmPassword.length > 0 },
  ];
  const isValid = passwordRules.every((r) => r.ok);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isValid || !currentPassword) return;
    setError('');
    setLoading(true);
    try {
      await gepgAuthApi.changePassword(currentPassword, newPassword);
      toast.success('Password changed', 'Your other signed-in sessions were ended.');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (err) {
      setError(gepgErrorMessage(err, 'Failed to change password. Please try again.'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="max-w-md space-y-5">
      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700 dark:border-red-500/20 dark:bg-red-500/10 dark:text-red-400">
          {error}
        </div>
      )}

      <PasswordInput
        label="Current Password"
        value={currentPassword}
        onChange={setCurrentPassword}
        show={showCurrent}
        onToggle={() => setShowCurrent((v) => !v)}
        placeholder="Enter your current password"
      />
      <PasswordInput
        label="New Password"
        value={newPassword}
        onChange={setNewPassword}
        show={showNew}
        onToggle={() => setShowNew((v) => !v)}
        placeholder="Enter new password"
      />
      <PasswordInput
        label="Confirm New Password"
        value={confirmPassword}
        onChange={setConfirmPassword}
        show={showConfirm}
        onToggle={() => setShowConfirm((v) => !v)}
        placeholder="Confirm new password"
      />

      {newPassword.length > 0 && (
        <div className="space-y-2 rounded-lg bg-gray-50 p-3 dark:bg-gray-800">
          {passwordRules.map((rule) => (
            <div key={rule.label} className="flex items-center gap-2">
              <span
                className={`flex h-4 w-4 flex-shrink-0 items-center justify-center rounded-full ${
                  rule.ok ? 'bg-green-500' : 'bg-gray-200 dark:bg-gray-700'
                }`}
              >
                {rule.ok && (
                  <svg width="8" height="8" viewBox="0 0 8 8" fill="none">
                    <path d="M1 4L3 6L7 2" stroke="white" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                )}
              </span>
              <span className={`text-xs ${rule.ok ? 'text-green-600 dark:text-green-400' : 'text-gray-500 dark:text-gray-400'}`}>
                {rule.label}
              </span>
            </div>
          ))}
        </div>
      )}

      <p className="text-xs text-gray-500 dark:text-gray-400">Changing your password signs you out everywhere else; this session stays signed in.</p>

      <Button size="sm" disabled={loading || !isValid || !currentPassword}>
        {loading ? 'Updating…' : 'Change Password'}
      </Button>
    </form>
  );
}

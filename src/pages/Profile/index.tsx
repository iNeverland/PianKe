import ActionButton from '@/components/common/ActionButton';
import { Input } from '@arco-design/web-react';
import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import Modal from '@/components/common/Modal';
import PasswordInput from '@/components/common/PasswordInput';
import { showErrorToast, showToast } from '@/components/common/Toast';
import defaultAvatar from '@/assets/brand/default-avatar.png';
import { changeCloudPassword, getCloudUser, logoutCloud, requestPasswordChangeCode, updateCloudProfile } from '@/lib/pocketbase';
import { clearOfflineCache } from '@/lib/offlineCache';
import AppIcon from '@/components/common/AppIcon';

function messageOf(error: unknown, fallback: string): string {
  if (error && typeof error === 'object' && 'response' in error) {
    const response = (error as { response?: { message?: string; data?: Record<string, { message?: string }> } }).response;
    const details = response?.data ? Object.values(response.data)[0]?.message : undefined;
    return details || response?.message || fallback;
  }
  return error instanceof Error ? error.message : fallback;
}

interface ProfileDialogProps {
  open: boolean;
  onClose: () => void;
  onProfileChange: () => void;
}

export default function ProfileDialog({ open, onClose, onProfileChange }: ProfileDialogProps) {
  const user = getCloudUser();
  const [displayName, setDisplayName] = useState(user?.displayName || '');
  const [avatarPreview, setAvatarPreview] = useState(user?.avatarUrl || '');
  const [avatarFile, setAvatarFile] = useState<File | null | undefined>(undefined);
  const [savingProfile, setSavingProfile] = useState(false);
  const [passwordOpen, setPasswordOpen] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordCode, setPasswordCode] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);
  const [sendingPasswordCode, setSendingPasswordCode] = useState(false);
  const [passwordCodeCooldown, setPasswordCodeCooldown] = useState(0);

  useEffect(() => () => {
    if (avatarPreview.startsWith('blob:')) URL.revokeObjectURL(avatarPreview);
  }, [avatarPreview]);

  useEffect(() => {
    if (!open || !user) return;
    setDisplayName(user.displayName || '');
    setAvatarPreview(user.avatarUrl || '');
    setAvatarFile(undefined);
  }, [open, user?.avatarUrl, user?.displayName]);

  useEffect(() => {
    if (passwordCodeCooldown <= 0) return;
    const timer = window.setTimeout(() => setPasswordCodeCooldown((seconds) => Math.max(0, seconds - 1)), 1000);
    return () => window.clearTimeout(timer);
  }, [passwordCodeCooldown]);

  if (!user) return null;

  function selectAvatar(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      showToast('头像仅支持 JPG、PNG 或 WebP 图片');
      event.target.value = '';
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      showToast('头像文件不能超过 5 MB');
      event.target.value = '';
      return;
    }
    if (avatarPreview.startsWith('blob:')) URL.revokeObjectURL(avatarPreview);
    setAvatarPreview(URL.createObjectURL(file));
    setAvatarFile(file);
  }

  async function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (savingProfile) return;
    setSavingProfile(true);
    try {
      await updateCloudProfile({ displayName, avatar: avatarFile });
      setAvatarFile(undefined);
      onProfileChange();
      showToast('个人资料已保存');
    } catch (error) {
      showErrorToast(messageOf(error, '保存个人资料失败'));
    } finally {
      setSavingProfile(false);
    }
  }

  async function savePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (savingPassword) return;
    if (newPassword.length < 8) {
      showToast('新密码至少需要 8 位');
      return;
    }
    if (newPassword !== confirmPassword) {
      showToast('两次输入的新密码不一致');
      return;
    }
    setSavingPassword(true);
    try {
      await changeCloudPassword(currentPassword, newPassword, passwordCode);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setPasswordCode('');
      setPasswordOpen(false);
      showToast('密码已修改');
    } catch (error) {
      showErrorToast(messageOf(error, '密码修改失败，请检查当前密码'));
    } finally {
      setSavingPassword(false);
    }
  }

  async function sendPasswordCode() {
    if (sendingPasswordCode || passwordCodeCooldown > 0) return;
    setSendingPasswordCode(true);
    try {
      await requestPasswordChangeCode();
      setPasswordCodeCooldown(30);
      showToast('验证码已发送，请查收邮箱');
    } catch (error) {
      showErrorToast(messageOf(error, '验证码发送失败，请稍后重试'));
    } finally {
      setSendingPasswordCode(false);
    }
  }

  function logout() {
    if (!window.confirm('确定要退出当前账号吗？')) return;
    // 必须先取 ownerId 再清会话：离线缓存是按账号 id 分区的。
    const ownerId = getCloudUser()?.id;
    logoutCloud();
    // 登出即清掉本机的明文离线内容。IndexedDB 里存着影评/短评/追剧感受的完整快照
    // 以及海报、截图 Blob，不清的话在共用电脑或二手设备上仍可被读出来。
    // 清理是异步的，失败也不能阻塞登出（最坏情况只是残留，与本次修复前一致）。
    if (ownerId) void clearOfflineCache(ownerId).catch(() => {});
    onClose();
  }

  return (
    <>
      <Modal open={open} onClose={onClose} width="540px" contentClassName="profile-modal-content">
      <div className="profile-dialog-shell">
        <div className="profile-dialog-header">
          <h2 className="profile-dialog-title">个人中心</h2>
          <button className="profile-dialog-close" type="button" onClick={onClose} aria-label="关闭个人中心">
            <AppIcon name="close" />
          </button>
        </div>
        <div className="profile-dialog-content">
        <form className="profile-panel" onSubmit={saveProfile}>
          <div className="profile-panel-heading">
            <h3>个人资料</h3>
          </div>
          <div className="profile-avatar-row">
            <img className="profile-avatar" src={avatarPreview || defaultAvatar} alt="当前头像" />
            <div>
              <label className="btn btn-secondary btn-sm cursor-pointer">
                <span className="control-text">更换头像</span>
                <input className="sr-only" type="file" accept="image/jpeg,image/png,image/webp" onChange={selectAvatar} />
              </label>
              <p className="profile-help">JPG、PNG 或 WebP，最大 5 MB</p>
              {avatarFile !== undefined && avatarPreview && (
                <button className="profile-reset-avatar" type="button" onClick={() => { if (avatarPreview.startsWith('blob:')) URL.revokeObjectURL(avatarPreview); setAvatarPreview(user.avatarUrl || ''); setAvatarFile(undefined); }}>
                  取消本次更换
                </button>
              )}
            </div>
          </div>
          <label className="profile-field">
            <span>昵称</span>
            <Input className="form-input" value={displayName} onChange={value => setDisplayName(value)} placeholder="输入你的昵称" maxLength={100} autoComplete="name" />
          </label>
          <label className="profile-field">
            <span>邮箱</span>
            <Input className="form-input" value={user.email} readOnly aria-readonly="true" />
          </label>
          <div className="profile-actions"><ActionButton className="btn btn-primary" type="submit" disabled={savingProfile}>{savingProfile ? '保存中…' : '保存资料'}</ActionButton></div>
        </form>

        <section className="profile-panel profile-security-panel">
          <div className="profile-panel-heading"><h3>账号与安全</h3></div>
          <div className="profile-action-row"><div><strong>登录密码</strong><p>定期修改密码能更好地保护你的观影记录。</p></div><ActionButton className="btn btn-secondary btn-sm" onClick={() => setPasswordOpen(true)}>修改密码</ActionButton></div>
          <div className="profile-action-row profile-logout-row"><div><strong>退出登录</strong><p>退出后，本机将不再保留此账号的登录状态与离线内容。</p></div><ActionButton className="btn btn-ghost btn-sm text-red" onClick={logout}>退出登录</ActionButton></div>
        </section>
        </div>
      </div>
      </Modal>

      <Modal open={passwordOpen} onClose={() => { if (!savingPassword) setPasswordOpen(false); }} title="修改密码" width="440px">
        <form className="profile-password-form" onSubmit={savePassword}>
          {/* 空格 placeholder 是纯 CSS 钩子：让空态线条变浅（见 index.css「空态浅灰」段落），文本本身不可见 */}
          <label className="profile-field"><span>当前密码</span><PasswordInput value={currentPassword} onChange={setCurrentPassword} placeholder=" " autoComplete="current-password" required /></label>
          <label className="profile-field"><span>新密码</span><PasswordInput value={newPassword} onChange={setNewPassword} placeholder=" " autoComplete="new-password" minLength={8} required /></label>
          <label className="profile-field"><span>确认新密码</span><PasswordInput value={confirmPassword} onChange={setConfirmPassword} placeholder=" " autoComplete="new-password" minLength={8} required /></label>
          <label className="profile-field"><span>邮箱验证码</span><div className="flex gap-2"><Input className="form-input min-w-0 flex-1" value={passwordCode} onChange={value => setPasswordCode(value)} placeholder=" " autoComplete="one-time-code" required /><ActionButton className="btn btn-secondary whitespace-nowrap" type="button" onClick={sendPasswordCode} disabled={sendingPasswordCode || passwordCodeCooldown > 0}>{sendingPasswordCode ? '发送中…' : passwordCodeCooldown > 0 ? `${passwordCodeCooldown} 秒后重发` : '获取验证码'}</ActionButton></div></label>
          <div className="profile-modal-actions"><ActionButton className="btn btn-ghost" type="button" onClick={() => setPasswordOpen(false)} disabled={savingPassword}>取消</ActionButton><ActionButton className="btn btn-primary" type="submit" disabled={savingPassword}>{savingPassword ? '修改中…' : '确认修改'}</ActionButton></div>
        </form>
      </Modal>
    </>
  );
}

import ActionButton from '@/components/common/ActionButton';
import { Input } from '@arco-design/web-react';
import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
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
  const avatarInput = useRef<HTMLInputElement>(null);
  const [avatarPreview, setAvatarPreview] = useState('');
  const [avatarFile, setAvatarFile] = useState<File>();
  const [savingProfile, setSavingProfile] = useState(false);
  const [passwordOpen, setPasswordOpen] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordCode, setPasswordCode] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);
  const [sendingPasswordCode, setSendingPasswordCode] = useState(false);
  const [passwordCodeCooldown, setPasswordCodeCooldown] = useState(0);

  // 只回收本次选择的图片，账号头像的缓存地址由云端数据层管理。
  useEffect(() => {
    if (!avatarFile) {
      setAvatarPreview('');
      return;
    }
    const url = URL.createObjectURL(avatarFile);
    setAvatarPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [avatarFile]);

  useEffect(() => {
    if (open) setDisplayName(user?.displayName || '');
    else setAvatarFile(undefined);
  }, [open, user?.displayName]);

  useEffect(() => {
    if (passwordCodeCooldown <= 0) return;
    const timer = window.setTimeout(() => setPasswordCodeCooldown((seconds) => Math.max(0, seconds - 1)), 1000);
    return () => window.clearTimeout(timer);
  }, [passwordCodeCooldown]);

  if (!user) return null;
  const hasChanges = !!avatarFile || displayName.trim() !== user.displayName;

  function closeProfile() {
    if (savingProfile) return;
    if (hasChanges && !window.confirm('放弃未保存的个人资料修改？')) return;
    onClose();
  }

  function selectAvatar(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    event.target.value = '';
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      showToast('头像仅支持 JPG、PNG 或 WebP 图片');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      showToast('头像文件不能超过 5 MB');
      return;
    }
    setAvatarFile(file);
  }

  async function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (savingProfile || !hasChanges) return;
    setSavingProfile(true);
    try {
      const saved = await updateCloudProfile({ displayName, avatar: avatarFile });
      setDisplayName(saved.displayName);
      setAvatarFile(undefined);
      onProfileChange();
      showToast('个人资料已保存');
    } catch (error) {
      showErrorToast(messageOf(error, '保存个人资料失败'));
    } finally {
      setSavingProfile(false);
    }
  }

  function closePassword() {
    setCurrentPassword('');
    setNewPassword('');
    setConfirmPassword('');
    setPasswordCode('');
    setPasswordOpen(false);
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
      closePassword();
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
    const hasDraft = document.querySelector('.movie-editor[data-unsaved=true]') || hasChanges;
    if (!window.confirm(hasDraft ? '退出会丢失未保存的修改，确定要退出吗？' : '确定要退出当前账号吗？')) return;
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
      <Modal open={open} onClose={closeProfile} title="个人中心" width="520px" contentClassName="profile-modal-content">
        <button className="profile-dialog-close" type="button" onClick={closeProfile} disabled={savingProfile} aria-label="关闭个人中心">
          <AppIcon name="close" />
        </button>
        <div className="profile-dialog-content">
          <form className="profile-details" onSubmit={saveProfile} aria-label="个人资料">
            <div className="profile-avatar-row">
              <img className="profile-avatar" src={avatarPreview || user.avatarUrl || defaultAvatar} alt={avatarFile ? '新头像预览' : '当前头像'} />
              <div>
                <div className="profile-avatar-actions">
                  <button className="btn btn-secondary btn-sm" type="button" disabled={savingProfile}
                    onClick={() => avatarInput.current?.click()} aria-describedby="avatar-help">
                    <AppIcon name="camera" />更换头像
                  </button>
                  <input ref={avatarInput} hidden type="file" accept="image/jpeg,image/png,image/webp" onChange={selectAvatar} />
                  {avatarFile && (
                    <button className="text-action profile-reset-avatar" type="button"
                      disabled={savingProfile} onClick={() => setAvatarFile(undefined)}>撤销更换</button>
                  )}
                </div>
                <p id="avatar-help" className="profile-help">支持 JPG、PNG、WebP，最大 5 MB</p>
              </div>
            </div>
            <div className="profile-name-row">
              <label htmlFor="profile-name">昵称</label>
              <Input id="profile-name" className="form-input" value={displayName} onChange={setDisplayName}
                placeholder="输入你的昵称" maxLength={100} autoComplete="name" disabled={savingProfile} />
              <ActionButton className="btn btn-primary" type="submit" disabled={savingProfile || !hasChanges}>
                {savingProfile ? '保存中…' : '保存资料'}
              </ActionButton>
            </div>
            <div className="profile-email-row">
              <span>邮箱</span>
              <span className="profile-email" title={user.email}>{user.email}</span>
              <span className="profile-readonly"><AppIcon name="lock" />只读</span>
            </div>
          </form>

          <section className="profile-security" aria-labelledby="profile-security-title">
            <h3 id="profile-security-title">账号与安全</h3>
            <button type="button" className="profile-action-row" disabled={savingProfile}
              onClick={() => setPasswordOpen(true)} aria-label="修改密码" aria-describedby="profile-password-help">
              <span className="profile-action-icon"><AppIcon name="lock" /></span>
              <span>
                <strong>修改密码</strong>
                <span className="profile-help" id="profile-password-help">使用当前密码和邮箱验证码确认身份</span>
              </span>
              <AppIcon name="chevronRight" />
            </button>
            <button type="button" className="profile-action-row profile-logout-row" disabled={savingProfile}
              onClick={logout} aria-label="退出登录" aria-describedby="profile-logout-help">
              <span className="profile-action-icon"><AppIcon name="logout" /></span>
              <span>
                <strong>退出登录</strong>
                <span className="profile-help" id="profile-logout-help">退出后将清除本机上的登录状态和离线内容</span>
              </span>
              <AppIcon name="chevronRight" />
            </button>
          </section>
        </div>
      </Modal>

      <Modal open={passwordOpen} onClose={() => { if (!savingPassword) closePassword(); }} title="修改密码" width="440px" contentClassName="profile-password-modal">
        <form className="profile-password-form" onSubmit={savePassword}>
          <div className="profile-field">
            <label htmlFor="profile-current-password">当前密码</label>
            <PasswordInput id="profile-current-password" value={currentPassword} onChange={setCurrentPassword}
              placeholder="输入当前密码" autoComplete="current-password" required />
          </div>
          <div className="profile-field">
            <label htmlFor="profile-new-password">新密码</label>
            <PasswordInput id="profile-new-password" value={newPassword} onChange={setNewPassword}
              placeholder="至少 8 位" autoComplete="new-password" minLength={8} required />
          </div>
          <div className="profile-field">
            <label htmlFor="profile-confirm-password">确认新密码</label>
            <PasswordInput id="profile-confirm-password" value={confirmPassword} onChange={setConfirmPassword}
              placeholder="再次输入新密码" autoComplete="new-password" minLength={8} required />
          </div>
          <div className="profile-field">
            <label htmlFor="profile-password-code">邮箱验证码</label>
            <div className="flex gap-2">
              <Input id="profile-password-code" className="form-input min-w-0 flex-1" value={passwordCode}
                onChange={setPasswordCode} placeholder="输入邮箱验证码" autoComplete="one-time-code" required />
              <ActionButton className="btn btn-secondary whitespace-nowrap" type="button" onClick={sendPasswordCode}
                disabled={sendingPasswordCode || passwordCodeCooldown > 0}>
                {sendingPasswordCode ? '发送中…' : passwordCodeCooldown > 0 ? passwordCodeCooldown + ' 秒后重发' : '获取验证码'}
              </ActionButton>
            </div>
          </div>
          <div className="profile-modal-actions">
            <ActionButton className="btn btn-ghost" type="button" onClick={closePassword} disabled={savingPassword}>取消</ActionButton>
            <ActionButton className="btn btn-primary" type="submit" disabled={savingPassword}>
              {savingPassword ? '修改中…' : '确认修改'}
            </ActionButton>
          </div>
        </form>
      </Modal>
    </>
  );
}

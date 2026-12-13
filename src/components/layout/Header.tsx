import ActionButton from '@/components/common/ActionButton';
import AppIcon from '@/components/common/AppIcon';
import { type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';

interface HeaderProps {
  title?: string;
  subtitle?: string;
  showAdd?: boolean;
  addLoading?: boolean;
  onBack?: () => void;
  children?: ReactNode;
}

export function BackButton({ onClick, className = '' }: { onClick: () => void; className?: string }) {
  return (
    <ActionButton className={`section-link page-back ${className}`} onClick={onClick}>
      <AppIcon name="chevronLeft" className="w-3.5 h-3.5" />
      <span className="page-back-label">返回</span>
    </ActionButton>
  );
}

export default function Header({ title, subtitle, onBack, showAdd = !onBack, addLoading, children }: HeaderProps) {
  const navigate = useNavigate();

  return (
    <header className="app-header">
      {onBack && <BackButton onClick={onBack} />}
      <div className="header-greeting">
        {/* 页面主标题用 h1：应用内此前不存在 h1，标题大纲缺少根节点（WCAG 1.3.1 / 2.4.6 最佳实践） */}
        <h1>{title || 'Hello'}</h1>
        {subtitle && <p>{subtitle}</p>}
      </div>
      {(children || showAdd) && (
        <div className="header-actions">
          {children}
          {showAdd && (
            <ActionButton
              onClick={() => navigate('/movie/new')}
              className={`btn btn-primary btn-toolbar${addLoading ? ' loading' : ''}`}
              disabled={addLoading}
            >
              <AppIcon name="add" />
              添加
            </ActionButton>
          )}
        </div>
      )}
    </header>
  );
}

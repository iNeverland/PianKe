import ActionButton from '@/components/common/ActionButton';
import { Input } from '@arco-design/web-react';
import { useState } from 'react';
import AppIcon from '@/components/common/AppIcon';

interface PasswordInputProps {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  autoComplete?: string;
  required?: boolean;
  minLength?: number;
  className?: string;
  /** 校验失败时置为 true（aria-invalid），便于读屏播报错误状态 */
  invalid?: boolean;
  /** 关联的错误提示元素 id（aria-describedby） */
  describedBy?: string;
}

export default function PasswordInput({ id, value, onChange, placeholder, autoComplete, required, minLength, className, invalid, describedBy }: PasswordInputProps) {
  const [visible, setVisible] = useState(false);
  return (
    <div className="password-input-wrap">
      <Input
        id={id}
        className={`form-input password-input${className ? ` ${className}` : ''}`}
        type={visible ? 'text' : 'password'}
        value={value}
        onChange={value => onChange(value)}
        aria-label={id ? undefined : placeholder || '密码'}
        placeholder={placeholder}
        autoComplete={autoComplete}
        required={required}
        minLength={minLength}
        aria-invalid={invalid || undefined}
        aria-describedby={describedBy}
      />
      <ActionButton
        type="button"
        className="password-toggle"
        onClick={() => setVisible((current) => !current)}
        aria-label={visible ? '隐藏密码' : '显示密码'}
        title={visible ? '隐藏密码' : '显示密码'}
      >
        <AppIcon name={visible ? 'eyeOff' : 'eye'} className="icon-md" />
      </ActionButton>
    </div>
  );
}

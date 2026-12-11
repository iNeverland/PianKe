import { Button, type ButtonProps } from '@arco-design/web-react';

type ActionButtonProps = Omit<ButtonProps, 'type' | 'className'> & {
  className?: string;
  type?: ButtonProps['htmlType'];
};

export default function ActionButton({ className = '', type = 'button', ...props }: ActionButtonProps) {
  const classes = className.split(/\s+/);
  const danger = classes.includes('btn-danger');
  const appearance = danger || classes.includes('btn-primary') || classes.includes('primary')
    ? 'primary'
    : classes.includes('btn-secondary') ? 'outline' : 'text';

  return (
    <Button
      type={appearance}
      status={danger ? 'danger' : 'default'}
      size={classes.includes('btn-sm') ? 'small' : 'default'}
      {...props}
      htmlType={type}
      className={`app-action ${className}`}
    />
  );
}

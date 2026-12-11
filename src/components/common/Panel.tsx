import { Card, type CardProps } from '@arco-design/web-react';

export default function Panel({ className = '', ...props }: CardProps & { className?: string }) {
  return (
    <Card
      bordered={false}
      {...props}
      className={`app-panel ${className}`}
    />
  );
}

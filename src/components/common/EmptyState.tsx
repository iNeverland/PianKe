import Panel from '@/components/common/Panel';

interface EmptyStateProps {
  icon?: React.ReactNode;
  title: string;
  description?: string;
  action?: React.ReactNode;
}

export default function EmptyState({ icon, title, description, action }: EmptyStateProps) {
  return (
    <Panel className="empty-state">
      {icon && <div style={{ color: 'var(--text-muted)', marginBottom: '16px' }}>{icon}</div>}
      <h3>{title}</h3>
      {description && <p>{description}</p>}
      {action && <div style={{ marginTop: '20px' }}>{action}</div>}
    </Panel>
  );
}

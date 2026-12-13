import { CircleCheck, Info, TriangleAlert, CircleAlert } from 'lucide-react';
import type { ReactNode } from 'react';

interface AlertProps {
  kind?: 'error' | 'info' | 'success' | 'warning';
  title?: string;
  children?: ReactNode;
  action?: ReactNode;
}

/** Errors use role="alert" so screen readers announce them immediately. */
export function Alert({ kind = 'error', title, children, action }: AlertProps) {
  const Icon = { error: CircleAlert, info: Info, warning: TriangleAlert, success: CircleCheck }[kind];
  return (
    <div className={`alert alert--${kind}`} role={kind === 'error' ? 'alert' : 'status'}>
      <Icon size={19} aria-hidden />
      {title && <p className="alert__title">{title}</p>}
      {children && <div className="alert__body">{children}</div>}
      {action && <div className="alert__action">{action}</div>}
    </div>
  );
}

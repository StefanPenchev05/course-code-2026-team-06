import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { ChevronRight, type LucideIcon } from 'lucide-react';

interface HeadingProps {
  category: string;
  title: string;
  children?: ReactNode;
  action?: ReactNode;
}

export function Heading({category, title, action, children}: HeadingProps){
  return <header className="heading">
    <div><span className="eyebrow">{category}</span><h1>{title}</h1>{children && <p>{children}</p>}</div>
    {action}
  </header>
}

export function TaskLink({to,label,icon: Icon, hint}:{to:string;label:string;icon:LucideIcon;hint?:string}){
  return <Link className="task-link" to={to} aria-label={label}>
    <Icon aria-hidden size={21}/><span>{label}{hint && <small>{hint}</small>}</span><ChevronRight aria-hidden size={17}/>
  </Link>
}

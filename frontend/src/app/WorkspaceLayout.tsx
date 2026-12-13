import { useState } from 'react';
import { Link, Outlet, useLocation } from 'react-router';
import {BookOpen,CalendarClock,ChartNoAxesColumn,ChevronDown,ClipboardList,Flag,GraduationCap,Inbox,MessageSquareWarning,UserRoundCheck} from 'lucide-react';

const reviewTools = [
  ['verifications','Student registrations', UserRoundCheck],
  ['tutor-applications','Tutor applications', GraduationCap],
  ['no-show-reports','No-show reports', CalendarClock],
  ['issues','Problem reports', MessageSquareWarning],
  ['flags','Flagged accounts', Flag],
] as const;
const teachingTools = [
  ['', 'Sessions', Inbox],
  ['availability', 'Availability', CalendarClock],
  ['subjects', 'Subjects', BookOpen],
  ['activity', 'Activity', ChartNoAxesColumn],
] as const;

export function WorkspaceLayout({reviews=false}:{reviews?:boolean}){
  const { pathname } = useLocation();
  const section=pathname.split('/')[2];
  const active=reviews ? section==='users'?'flags':section||'verifications' : section||'';
  const tools=reviews?reviewTools:teachingTools;
  const [openedAt,setOpenedAt]=useState<string>();
  const open=openedAt===pathname;
  return <div className={'workspace-layout '+(reviews?'review-layout':'teaching-layout')}>
    <nav aria-label={reviews?'Review queues':'Teaching tools'} className="workspace-nav">
      <div className="workspace-title">{reviews?<ClipboardList aria-hidden/>:<GraduationCap aria-hidden/>}{reviews?'Review queues':'Teaching'}</div>
      {reviews&&<button type="button" className="queue-switcher" aria-expanded={open} aria-controls="workspace-links" onClick={()=>setOpenedAt(open?undefined:pathname)}>
        <ClipboardList size={18} aria-hidden/> {tools.find(([path])=>path===active)?.[1]} <ChevronDown size={16} aria-hidden/>
      </button>}
      <div id="workspace-links" className="workspace-links" data-open={open}>
      {tools.map(([path,label,Icon])=><Link key={path} to={(reviews?'/coordinator':'/tutor')+(path?'/'+path:'')} aria-current={path===active?'page':undefined} onClick={()=>setOpenedAt(undefined)}>
        <Icon size={18} aria-hidden/>{label}
      </Link>)}
      </div>
    </nav>
    <div className="work-area"><Outlet/></div>
  </div>
}

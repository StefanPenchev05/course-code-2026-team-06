export const coordinatorSections = [
  {
    title: 'Review',
    links: [
      { to: '/coordinator/verifications', icon: 'verify', label: 'Student registrations', description: 'Verify student details against university records.' },
      { to: '/coordinator/tutor-applications', icon: 'academy', label: 'Tutor applications', description: 'Review evidence and approve tutors for a subject.' },
      { to: '/coordinator/no-show-reports', icon: 'clock', label: 'No-show reports', description: 'Review attendance allegations and record decisions.' },
      { to: '/coordinator/issues', icon: 'help', label: 'Problem reports', description: 'Investigate and resolve reported problems.' },
    ],
  },
  {
    title: 'Manage',
    links: [
      { to: '/coordinator/tutors', icon: 'people', label: 'Tutors', description: 'See tutor schedules, activity and feedback.' },
      { to: '/coordinator/flags', icon: 'report', label: 'Flagged accounts', description: 'Review violations and manage suspensions.' },
    ],
  },
  {
    title: 'Reports',
    links: [
      { to: '/coordinator/sponsor-reports', icon: 'chart', label: 'Sponsor reports', description: 'Create and download anonymized semester figures.' },
    ],
  },
] as const;

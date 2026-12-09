export const coordinatorSections = [
  {
    title: 'Review',
    links: [
      { to: '/coordinator/verifications', label: 'Student registrations', description: 'Verify student details against university records.' },
      { to: '/coordinator/tutor-applications', label: 'Tutor applications', description: 'Review evidence and approve tutors for a subject.' },
      { to: '/coordinator/no-show-reports', label: 'No-show reports', description: 'Review attendance allegations and record decisions.' },
      { to: '/coordinator/issues', label: 'Problem reports', description: 'Investigate and resolve reported problems.' },
    ],
  },
  {
    title: 'Manage',
    links: [
      { to: '/coordinator/tutors', label: 'Tutors', description: 'See tutor schedules, activity and feedback.' },
      { to: '/coordinator/flags', label: 'Flagged accounts', description: 'Review violations and manage suspensions.' },
    ],
  },
  {
    title: 'Reports',
    links: [
      { to: '/coordinator/sponsor-reports', label: 'Sponsor reports', description: 'Create and download anonymized semester figures.' },
    ],
  },
];

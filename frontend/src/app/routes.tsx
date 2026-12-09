import type { RouteObject } from 'react-router';
import { HomePage } from '../pages/HomePage';
import { LoginPage } from '../pages/LoginPage';
import { MySessionsPage } from '../pages/MySessionsPage';
import { NotFoundPage } from '../pages/NotFoundPage';
import { RegisterPage } from '../pages/RegisterPage';
import { TeachingPage } from '../pages/TeachingPage';
import { TutorAvailabilityPage } from '../pages/TutorAvailabilityPage';
import { TutorProfilePage } from '../pages/TutorProfilePage';
import { TutorSearchPage } from '../pages/TutorSearchPage';
import { RouteErrorPage } from '../pages/RouteErrorPage';
import { AppLayout } from './AppLayout';
import { PublicOnly, RequireAuth, RequireRole } from './guards';
import { CoordinatorTutorApplicationPage } from '../pages/CoordinatorTutorApplicationPage';
import { CoordinatorTutorApplicationsPage } from '../pages/CoordinatorTutorApplicationsPage';
import { TutorApplicationsPage } from '../pages/TutorApplicationsPage';
import { TutorActivityPage } from '../pages/TutorActivityPage';
import { CoordinatorHomePage } from '../pages/CoordinatorHomePage';
import { CoordinatorTutorPage } from '../pages/CoordinatorTutorPage';
import { CoordinatorTutorsPage } from '../pages/CoordinatorTutorsPage';
import { CoordinatorVerificationPage } from '../pages/CoordinatorVerificationPage';
import { CoordinatorVerificationsPage } from '../pages/CoordinatorVerificationsPage';
import { ReportProblemPage } from '../pages/ReportProblemPage';
import { CoordinatorIssuePage } from '../pages/CoordinatorIssuePage';
import { CoordinatorIssuesPage } from '../pages/CoordinatorIssuesPage';
import { CoordinatorNoShowReportPage } from '../pages/CoordinatorNoShowReportPage';
import { CoordinatorNoShowReportsPage } from '../pages/CoordinatorNoShowReportsPage';
import { CoordinatorFlagsPage } from '../pages/CoordinatorFlagsPage';
import { CoordinatorUserPage } from '../pages/CoordinatorUserPage';
import { CoordinatorSponsorReportsPage } from '../pages/CoordinatorSponsorReportsPage';
import { ReviewQueueLayout } from '../pages/ReviewQueueLayout';
import { CoordinatorWorkspace } from '../pages/CoordinatorWorkspace';

/**
 * All screens of the app. Replace a ComingSoonPage with the real page when
 * its issue is implemented; the issue number is shown on the placeholder.
 */
export const routes: RouteObject[] = [
  {
    path: '/',
    element: <AppLayout />,
    errorElement: <RouteErrorPage />,
    children: [
      {
        element: <PublicOnly />,
        children: [
          { path: 'login', element: <LoginPage /> },
          { path: 'register', element: <RegisterPage /> },
        ],
      },
      {
        element: <RequireAuth />,
        children: [
          { index: true, element: <HomePage /> },
          {
            element: <RequireRole verifiedStudent />,
            children: [
              { path: 'tutors', element: <TutorSearchPage /> },
              { path: 'tutors/:id', element: <TutorProfilePage /> },
              { path: 'sessions', element: <MySessionsPage /> },
              { path: 'calendar', lazy: async () => ({ Component: (await import('../pages/CalendarPage')).CalendarPage }) },
              { path: 'tutors/:id/calendar', lazy: async () => ({ Component: (await import('../pages/CalendarPage')).TutorCalendarPage }) },
              { path: 'tutor-applications', element: <TutorApplicationsPage /> },
              { path: 'report', element: <ReportProblemPage /> },
            ],
          },
          {
            element: <RequireRole role="tutor" />,
            children: [
              { path: 'tutor/availability', element: <TutorAvailabilityPage /> },
              { path: 'tutor', element: <TeachingPage /> },
              { path: 'tutor/activity', element: <TutorActivityPage /> },
            ],
          },
          {
            element: <RequireRole role="coordinator" />,
            children: [
              {
                element: <CoordinatorWorkspace />,
                children: [
                  {
                    path: 'coordinator/tutor-applications',
                    element: <ReviewQueueLayout key="tutor-applications"><CoordinatorTutorApplicationsPage /></ReviewQueueLayout>,
                    children: [{ path: ':id', element: <CoordinatorTutorApplicationPage /> }],
                  },
                  { path: 'coordinator', element: <CoordinatorHomePage /> },
                  { path: 'coordinator/tutors', element: <CoordinatorTutorsPage /> },
                  { path: 'coordinator/tutors/:id', element: <CoordinatorTutorPage /> },
                  { path: 'coordinator/tutors/:id/calendar', lazy: async () => ({ Component: (await import('../pages/CalendarPage')).CoordinatorCalendarPage }) },
                  {
                    path: 'coordinator/verifications',
                    element: <ReviewQueueLayout key="verifications"><CoordinatorVerificationsPage /></ReviewQueueLayout>,
                    children: [{ path: ':id', element: <CoordinatorVerificationPage /> }],
                  },
                  {
                    path: 'coordinator/issues',
                    element: <ReviewQueueLayout key="issues"><CoordinatorIssuesPage /></ReviewQueueLayout>,
                    children: [{ path: ':id', element: <CoordinatorIssuePage /> }],
                  },
                  {
                    path: 'coordinator/no-show-reports',
                    element: <ReviewQueueLayout key="no-show-reports"><CoordinatorNoShowReportsPage /></ReviewQueueLayout>,
                    children: [{ path: ':id', element: <CoordinatorNoShowReportPage /> }],
                  },
                  { path: 'coordinator/flags', element: <CoordinatorFlagsPage /> },
                  { path: 'coordinator/users/:id', element: <CoordinatorUserPage /> },
                  { path: 'coordinator/sponsor-reports', element: <CoordinatorSponsorReportsPage /> },
                ],
              },
            ],
          },
        ],
      },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
];

import type { RouteObject } from 'react-router';
import { HomePage } from '../pages/HomePage';
import { LoginPage } from '../pages/LoginPage';
import { MySessionsPage } from '../pages/MySessionsPage';
import { NotFoundPage } from '../pages/NotFoundPage';
import { RegisterPage } from '../pages/RegisterPage';
import { TeachingSubjectsPage } from '../pages/TeachingSubjectsPage';
import { TeachingPage } from '../pages/TeachingPage';
import { TutorAvailabilityPage } from '../pages/TutorAvailabilityPage';
import { TutorProfilePage } from '../pages/TutorProfilePage';
import { TutorSearchPage } from '../pages/TutorSearchPage';
import { RouteErrorPage } from '../pages/RouteErrorPage';
import { AppLayout } from './AppLayout';
import { PublicOnly, RequireAuth, RequireRole } from './guards';
import { TutorApplicationsPage } from '../pages/TutorApplicationsPage';
import { TutorActivityPage } from '../pages/TutorActivityPage';
import { ReportProblemPage } from '../pages/ReportProblemPage';
import { PageLoader } from '../shared/ui';
import { WorkspaceLayout } from './WorkspaceLayout';

export const routes: RouteObject[] = [
  {
    path: '/',
    element: <AppLayout />,
    hydrateFallbackElement: <PageLoader />,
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
              { path: 'tutor-applications', element: <TutorApplicationsPage /> },
              { path: 'report', element: <ReportProblemPage /> },
            ],
          },
          {
            element: <RequireRole role="tutor" />,
            children: [
              {
                element: <WorkspaceLayout />,
                children: [
                  { path: 'tutor/availability', element: <TutorAvailabilityPage /> },
                  { path: 'tutor', element: <TeachingPage /> },
                  { path: 'tutor/subjects', element: <TeachingSubjectsPage /> },
                  { path: 'tutor/activity', element: <TutorActivityPage /> },
                ],
              },
            ],
          },
          {
            element: <RequireRole role="coordinator" />,
            children: [
              {
                path: 'coordinator/participation',
                lazy: async () => ({
                  Component: (await import('../pages/CoordinatorParticipationPage')).CoordinatorParticipationPage,
                }),
              },
              {
                path: 'coordinator/tutors',
                lazy: async () => ({
                  Component: (await import('../pages/CoordinatorTutorsPage')).CoordinatorTutorsPage,
                }),
              },
              {
                path: 'coordinator/tutors/:id',
                lazy: async () => ({ Component: (await import('../pages/CoordinatorTutorPage')).CoordinatorTutorPage }),
              },
              {
                path: 'coordinator/sponsor-reports',
                lazy: async () => ({
                  Component: (await import('../pages/CoordinatorSponsorReportsPage')).CoordinatorSponsorReportsPage,
                }),
              },
              {
                element: <WorkspaceLayout reviews />,
                children: [
                  {
                    path: 'coordinator/tutor-applications',
                    lazy: async () => ({
                      Component: (await import('../pages/CoordinatorTutorApplicationsPage'))
                        .CoordinatorTutorApplicationsPage,
                    }),
                  },
                  {
                    path: 'coordinator/tutor-applications/:id',
                    lazy: async () => ({
                      Component: (await import('../pages/CoordinatorTutorApplicationPage'))
                        .CoordinatorTutorApplicationPage,
                    }),
                  },
                  {
                    path: 'coordinator',
                    lazy: async () => ({
                      Component: (await import('../pages/CoordinatorHomePage')).CoordinatorHomePage,
                    }),
                  },
                  {
                    path: 'coordinator/verifications',
                    lazy: async () => ({
                      Component: (await import('../pages/CoordinatorVerificationsPage')).CoordinatorVerificationsPage,
                    }),
                  },
                  {
                    path: 'coordinator/verifications/:id',
                    lazy: async () => ({
                      Component: (await import('../pages/CoordinatorVerificationPage')).CoordinatorVerificationPage,
                    }),
                  },
                  {
                    path: 'coordinator/issues',
                    lazy: async () => ({
                      Component: (await import('../pages/CoordinatorIssuesPage')).CoordinatorIssuesPage,
                    }),
                  },
                  {
                    path: 'coordinator/issues/:id',
                    lazy: async () => ({
                      Component: (await import('../pages/CoordinatorIssuePage')).CoordinatorIssuePage,
                    }),
                  },
                  {
                    path: 'coordinator/no-show-reports',
                    lazy: async () => ({
                      Component: (await import('../pages/CoordinatorNoShowReportsPage')).CoordinatorNoShowReportsPage,
                    }),
                  },
                  {
                    path: 'coordinator/no-show-reports/:id',
                    lazy: async () => ({
                      Component: (await import('../pages/CoordinatorNoShowReportPage')).CoordinatorNoShowReportPage,
                    }),
                  },
                  {
                    path: 'coordinator/flags',
                    lazy: async () => ({
                      Component: (await import('../pages/CoordinatorFlagsPage')).CoordinatorFlagsPage,
                    }),
                  },
                  {
                    path: 'coordinator/users/:id',
                    lazy: async () => ({
                      Component: (await import('../pages/CoordinatorUserPage')).CoordinatorUserPage,
                    }),
                  },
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

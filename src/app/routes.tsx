import { Navigate, Outlet, type RouteObject } from 'react-router';
import { AuditPage } from '@/features/audit/AuditPage';
import { LoginPage } from '@/features/auth/LoginPage';
import { RequireAuth } from '@/features/auth/RequireAuth';
import { ClinicDetailModal } from '@/features/clinics/ClinicDetailModal';
import { ClinicsPage } from '@/features/clinics/ClinicsPage';
import { OnboardClinicPage } from '@/features/clinics/OnboardClinicPage';
import { EditPlanPage, NewPlanPage } from '@/features/plans/PlanFormPage';
import { PlansPage } from '@/features/plans/PlansPage';
import { ConsoleLayout } from './ConsoleLayout';
import { NotFoundPage } from './NotFoundPage';
import { RouteError } from './RouteError';

export const routes: RouteObject[] = [
  {
    element: <Outlet />,
    errorElement: <RouteError />,
    children: [
      { path: '/login', element: <LoginPage /> },
      {
        element: <RequireAuth />,
        children: [
          {
            element: <ConsoleLayout />,
            children: [
              { path: '/', element: <Navigate to="/clinics" replace /> },
              // The list stays mounted behind the detail modal: /clinics/:id renders list + modal.
              { path: '/clinics', element: <ClinicsPage />, children: [{ path: ':id', element: <ClinicDetailModal /> }] },
              { path: '/clinics/new', element: <OnboardClinicPage /> },
              { path: '/plans', element: <PlansPage /> },
              { path: '/plans/new', element: <NewPlanPage /> },
              { path: '/plans/:id/edit', element: <EditPlanPage /> },
              { path: '/audit', element: <AuditPage /> },
              { path: '*', element: <NotFoundPage /> },
            ],
          },
        ],
      },
    ],
  },
];

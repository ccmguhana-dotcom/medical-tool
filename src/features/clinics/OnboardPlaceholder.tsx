import { NotImplementedPage } from '@/shared/ui/NotImplemented';

export const OnboardClinicPage = () => (
  <NotImplementedPage
    title="Onboard clinic"
    phase="the Onboarding phase"
    details="The 3-step wizard (clinic details, plan and duration, initial admin) is not built yet. No clinic or invite is created."
    backTo={{ to: '/clinics', label: 'Back to Clinics' }}
  />
);

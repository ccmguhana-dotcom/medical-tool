import { NotImplementedPage } from '@/shared/ui/NotImplemented';

export const AuditPage = () => (
  <NotImplementedPage title="Audit log" phase="the Audit log phase" details="The audit log needs a server-side audit record, which does not exist yet." backTo={{ to: '/clinics', label: 'Back to Clinics' }} />
);

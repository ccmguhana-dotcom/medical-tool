import { useParams } from 'react-router';
import { NotImplementedPage } from '@/shared/ui/NotImplemented';

const back = { to: '/plans', label: 'Back to Plans' };

export const PlansPage = () => (
  <NotImplementedPage title="Plans" phase="the Plans phase" details="The plans list (durations, prices, limits, Active/Retired) is not built yet." backTo={{ to: '/clinics', label: 'Back to Clinics' }} />
);
export const NewPlanPage = () => <NotImplementedPage title="New plan" phase="the Plans phase" details="The plan editor is not built yet." backTo={back} />;
export function EditPlanPage() {
  const { id = '' } = useParams();
  return <NotImplementedPage title="Edit plan" phase="the Plans phase" details={`The plan editor is not built yet (plan "${id}").`} backTo={back} />;
}

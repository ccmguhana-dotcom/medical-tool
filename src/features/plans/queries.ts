import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '@/shared/api/queryKeys';
import { createPlan, fetchPlan, fetchPlans, updatePlan } from './api';
import type { PlanInput } from './schemas';

export const usePlans = () =>
  useQuery({ queryKey: queryKeys.plans.list, queryFn: ({ signal }) => fetchPlans(signal), staleTime: 30_000, select: (d) => d.items });

export const usePlan = (id: string) => useQuery({ queryKey: queryKeys.plans.detail(id), queryFn: ({ signal }) => fetchPlan(id, signal) });

/** Plans appear in clinic lists/details (name, terms) and in the audit log, so refresh those too. */
function useInvalidateAfterPlanChange() {
  const client = useQueryClient();
  return () =>
    Promise.all([
      client.invalidateQueries({ queryKey: queryKeys.plans.all }),
      client.invalidateQueries({ queryKey: queryKeys.clinics.all }),
      client.invalidateQueries({ queryKey: queryKeys.audit.all }),
    ]);
}

export function useCreatePlan() {
  const invalidate = useInvalidateAfterPlanChange();
  return useMutation({ mutationFn: (input: PlanInput) => createPlan(input), onSuccess: invalidate });
}

export function useUpdatePlan(id: string) {
  const invalidate = useInvalidateAfterPlanChange();
  return useMutation({ mutationFn: (input: PlanInput) => updatePlan(id, input), onSuccess: invalidate });
}

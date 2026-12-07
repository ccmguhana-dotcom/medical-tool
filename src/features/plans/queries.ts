import { useQuery } from '@tanstack/react-query';
import { queryKeys } from '@/shared/api/queryKeys';
import { fetchPlanOptions } from './api';

export const usePlanOptions = () =>
  useQuery({
    queryKey: queryKeys.plans.options,
    queryFn: ({ signal }) => fetchPlanOptions(signal),
    staleTime: 5 * 60_000,
    select: (data) => data.items,
  });

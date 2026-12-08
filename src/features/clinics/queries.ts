import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '@/shared/api/queryKeys';
import * as api from './api';
import type { AdminCheckInput, DuplicateCheckInput } from './actionSchemas';
import type { ClinicFilters } from './filters';
import type { ClinicDetail } from './schemas';

export const useClinics = (filters: ClinicFilters) =>
  useQuery({
    queryKey: queryKeys.clinics.list(filters),
    queryFn: ({ signal }) => api.fetchClinics(filters, signal),
    placeholderData: keepPreviousData,
  });

export const useClinic = (id: string) =>
  useQuery({
    queryKey: queryKeys.clinics.detail(id),
    queryFn: ({ signal }) => api.fetchClinic(id, signal),
  });

export const duplicateQuery = (input: DuplicateCheckInput) => ({
  queryKey: queryKeys.clinics.duplicates(input),
  queryFn: ({ signal }: { signal: AbortSignal }) => api.checkDuplicates(input, signal),
  staleTime: 0,
});

export const useDuplicateCheck = (input: DuplicateCheckInput, enabled: boolean) => useQuery({ ...duplicateQuery(input), enabled, placeholderData: keepPreviousData });

export const useAdminIdentityCheck = (input: AdminCheckInput, enabled: boolean) =>
  useQuery({
    queryKey: queryKeys.clinics.adminIdentity(input),
    queryFn: ({ signal }) => api.checkAdminIdentity(input, signal),
    enabled: enabled && (input.email !== '' || input.mobile !== ''),
  });

/** After a successful change: show the server's answer at once, then refresh every list/detail and the audit logs. */
function useAfterClinicChange() {
  const client = useQueryClient();
  return async (clinic: ClinicDetail) => {
    client.setQueryData(queryKeys.clinics.detail(clinic.id), clinic);
    await Promise.all([
      client.invalidateQueries({ queryKey: queryKeys.clinics.all }),
      client.invalidateQueries({ queryKey: queryKeys.audit.all }),
    ]);
  };
}

export function useOnboardClinic() {
  const after = useAfterClinicChange();
  return useMutation({ mutationFn: api.onboardClinic, onSuccess: after });
}

/** One hook for every action on an existing clinic, so pending state, errors and invalidation behave the same. */
export function useClinicAction<V>(id: string, run: (id: string, values: V) => Promise<ClinicDetail>) {
  const after = useAfterClinicChange();
  return useMutation({ mutationFn: (values: V) => run(id, values), onSuccess: after });
}

export const useRenewClinic = (id: string) => useClinicAction(id, api.renewClinic);
export const useChangePlan = (id: string) => useClinicAction(id, api.changeClinicPlan);
export const useSetSuspension = (id: string) => useClinicAction<boolean>(id, api.setClinicSuspension);
export const useSaveGrace = (id: string) => useClinicAction(id, api.saveClinicGrace);
export const useAddTopUp = (id: string) => useClinicAction(id, api.addClinicTopUp);
export const useSaveAllowances = (id: string) => useClinicAction(id, api.saveClinicAllowances);
export const useResendInvite = (id: string) => useClinicAction<null>(id, (cid) => api.resendAdminInvite(cid));
export const useResetAdminAccess = (id: string) => useClinicAction<null>(id, (cid) => api.resetAdminAccess(cid));

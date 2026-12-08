import { useDebouncedCallback } from '@mantine/hooks';
import { useEffect, useRef, useState } from 'react';
import type { Plan } from '@/features/plans/schemas';
import { Icon } from '@/shared/ui/Icon';
import { QUICK_FILTER_GROUPS, isQuickFilter, type ClinicFilters } from './filters';

interface Props {
  value: ClinicFilters;
  plans: Plan[] | undefined;
  plansLoading: boolean;
  onChange: (next: ClinicFilters) => void;
}

const SEARCH_DEBOUNCE_MS = 300;

export function ClinicFilterBar({ value, plans, plansLoading, onChange }: Props) {
  // The input updates instantly; the URL (and therefore the request) follows after a short pause.
  const [text, setText] = useState(value.q);
  const committed = useRef(value.q);
  const latest = useRef(value);
  useEffect(() => {
    latest.current = value;
  });

  // Back/forward navigation or "Clear filters" change the URL from outside: mirror it in the input.
  useEffect(() => {
    if (value.q !== committed.current) {
      committed.current = value.q;
      setText(value.q);
    }
  }, [value.q]);

  const commitSearch = useDebouncedCallback((q: string) => {
    committed.current = q.trim();
    onChange({ ...latest.current, q: q.trim() });
  }, SEARCH_DEBOUNCE_MS);

  const planOptions = plans ?? [];
  const planKnown = value.plan === 'all' || planOptions.some((p) => p.id === value.plan);

  return (
    <div className="filters">
      <label className="search">
        <span className="sr">Search by clinic name, city, phone or Clinic ID</span>
        <Icon name="search" />
        <input
          type="search"
          placeholder="Search name, city, phone or Clinic ID"
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            commitSearch(e.target.value);
          }}
        />
      </label>
      <label className="plan">
        <span>Status &amp; expiry</span>
        <select
          value={value.show}
          onChange={(e) => {
            if (isQuickFilter(e.target.value)) onChange({ ...value, show: e.target.value });
          }}
        >
          <option value="all">All Clinics</option>
          {QUICK_FILTER_GROUPS.map((group) => (
            <optgroup key={group.label} label={group.label}>
              {group.options.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
      </label>
      <label className="plan">
        <span>Subscription plan</span>
        <select value={value.plan} disabled={plansLoading && !plans} onChange={(e) => onChange({ ...value, plan: e.target.value })}>
          <option value="all">All Plans</option>
          {!planKnown && <option value={value.plan}>{value.plan}</option>}
          {planOptions.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
              {p.active ? '' : ' (retired)'}
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}

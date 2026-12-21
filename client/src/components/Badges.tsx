import { Chip } from '@mui/material';
import { PRIORITY_META, STATUS_META } from '../constants';
import type { RequestPriority, RequestStatus } from '../types';

export function StatusChip({ status }: { status: RequestStatus }) {
  const meta = STATUS_META[status];
  return <Chip size="small" label={meta.label} color={meta.color} variant="outlined" />;
}

export function PriorityChip({ priority }: { priority: RequestPriority }) {
  const meta = PRIORITY_META[priority];
  return <Chip size="small" label={meta.label} color={meta.color} variant="outlined" />;
}

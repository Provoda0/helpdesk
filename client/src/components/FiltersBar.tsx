import { Button, InputAdornment, MenuItem, Paper, TextField } from '@mui/material';
import SearchRoundedIcon from '@mui/icons-material/SearchRounded';
import { CATEGORY_LABELS, PRIORITY_META, STATUS_META } from '../constants';
import { CATEGORIES, PRIORITIES, STATUSES } from '../types';
import type { CategoryFilter, PriorityFilter, RequestFilters, SortOption, StatusFilter } from '../utils/requestFilters';

const SORT_OPTIONS: Array<{ value: SortOption; label: string }> = [
  { value: 'created_desc', label: 'Сначала новые' },
  { value: 'created_asc', label: 'Сначала старые' },
  { value: 'priority_desc', label: 'По приоритету' },
];

interface FiltersBarProps {
  filters: RequestFilters;
  sort: SortOption;
  hasActiveFilters: boolean;
  onChange: (patch: Partial<RequestFilters>) => void;
  onSortChange: (sort: SortOption) => void;
  onReset: () => void;
}

const selectSx = {
  minWidth: { xs: 'calc(50% - 8px)', sm: 160 },
  flex: { xs: '1 1 40%', sm: '0 1 auto' },
} as const;

export function FiltersBar({ filters, sort, hasActiveFilters, onChange, onSortChange, onReset }: FiltersBarProps) {
  return (
    <Paper
      elevation={0}
      sx={{
        p: 2,
        mb: 3,
        border: '1px solid',
        borderColor: 'divider',
        borderRadius: 3,
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'center',
        gap: 1.5,
      }}
    >
      <TextField
        label="Поиск"
        placeholder="Название, автор, отдел..."
        value={filters.search}
        onChange={(event) => onChange({ search: event.target.value })}
        sx={{ flex: { xs: '1 1 100%', md: '1 1 260px' }, minWidth: { sm: 220 } }}
        slotProps={{
          input: {
            startAdornment: (
              <InputAdornment position="start">
                <SearchRoundedIcon fontSize="small" />
              </InputAdornment>
            ),
          },
        }}
      />

      <TextField
        select
        label="Статус"
        value={filters.status}
        onChange={(event) => onChange({ status: event.target.value as StatusFilter })}
        sx={selectSx}
      >
        <MenuItem value="all">Все статусы</MenuItem>
        {STATUSES.map((status) => (
          <MenuItem key={status} value={status}>
            {STATUS_META[status].label}
          </MenuItem>
        ))}
      </TextField>

      <TextField
        select
        label="Приоритет"
        value={filters.priority}
        onChange={(event) => onChange({ priority: event.target.value as PriorityFilter })}
        sx={selectSx}
      >
        <MenuItem value="all">Все приоритеты</MenuItem>
        {PRIORITIES.map((priority) => (
          <MenuItem key={priority} value={priority}>
            {PRIORITY_META[priority].label}
          </MenuItem>
        ))}
      </TextField>

      <TextField
        select
        label="Категория"
        value={filters.category}
        onChange={(event) => onChange({ category: event.target.value as CategoryFilter })}
        sx={selectSx}
      >
        <MenuItem value="all">Все категории</MenuItem>
        {CATEGORIES.map((category) => (
          <MenuItem key={category} value={category}>
            {CATEGORY_LABELS[category]}
          </MenuItem>
        ))}
      </TextField>

      <TextField
        select
        label="Сортировка"
        value={sort}
        onChange={(event) => onSortChange(event.target.value as SortOption)}
        sx={selectSx}
      >
        {SORT_OPTIONS.map((option) => (
          <MenuItem key={option.value} value={option.value}>
            {option.label}
          </MenuItem>
        ))}
      </TextField>

      <Button
        onClick={onReset}
        disabled={!hasActiveFilters}
        color="primary"
        sx={{ ml: { sm: 'auto' }, flexShrink: 0 }}
      >
        Сбросить фильтры
      </Button>
    </Paper>
  );
}

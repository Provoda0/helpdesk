import type { ReactNode } from 'react';
import { Box, ButtonBase, Paper, Typography } from '@mui/material';
import AssignmentOutlinedIcon from '@mui/icons-material/AssignmentOutlined';
import AutorenewRoundedIcon from '@mui/icons-material/AutorenewRounded';
import CheckCircleOutlineRoundedIcon from '@mui/icons-material/CheckCircleOutlineRounded';
import InboxOutlinedIcon from '@mui/icons-material/InboxOutlined';
import type { StatusFilter } from '../utils/requestFilters';

interface StatCardsProps {
  stats: Record<StatusFilter, number>;
  activeStatus: StatusFilter;
  onSelect: (status: StatusFilter) => void;
}

interface StatCardConfig {
  key: StatusFilter;
  label: string;
  icon: ReactNode;
  accent: string;
  soft: string;
}

const CARDS: StatCardConfig[] = [
  { key: 'all', label: 'Всего заявок', icon: <AssignmentOutlinedIcon />, accent: '#2563eb', soft: '#eff6ff' },
  { key: 'new', label: 'Новые', icon: <InboxOutlinedIcon />, accent: '#0284c7', soft: '#e0f2fe' },
  { key: 'in_progress', label: 'В работе', icon: <AutorenewRoundedIcon />, accent: '#d97706', soft: '#fef3c7' },
  { key: 'done', label: 'Выполнены', icon: <CheckCircleOutlineRoundedIcon />, accent: '#16a34a', soft: '#dcfce7' },
];

export function StatCards({ stats, activeStatus, onSelect }: StatCardsProps) {
  return (
    <Box
      sx={{
        display: 'grid',
        gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, minmax(0, 1fr))', lg: 'repeat(4, minmax(0, 1fr))' },
        gap: 2,
        mb: 3,
      }}
    >
      {CARDS.map((card) => {
        const active = activeStatus === card.key;

        return (
          <Paper
            key={card.key}
            elevation={0}
            sx={{
              border: '1px solid',
              borderColor: active ? card.accent : 'divider',
              borderRadius: 3,
              transition: 'transform 0.15s ease, box-shadow 0.15s ease, border-color 0.15s ease',
              boxShadow: active ? `0 8px 24px ${card.accent}22` : 'none',
              '&:hover': {
                borderColor: card.accent,
                transform: 'translateY(-2px)',
                boxShadow: '0 8px 24px rgba(15, 23, 42, 0.08)',
              },
            }}
          >
            <ButtonBase
              onClick={() => onSelect(card.key)}
              aria-pressed={active}
              aria-label={`${card.label}: ${stats[card.key]}`}
              sx={{
                width: '100%',
                height: '100%',
                p: 2.5,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'flex-start',
                gap: 2,
                textAlign: 'left',
                borderRadius: 3,
              }}
            >
              <Box
                sx={{
                  width: 48,
                  height: 48,
                  borderRadius: 2.5,
                  display: 'grid',
                  placeItems: 'center',
                  flexShrink: 0,
                  color: card.accent,
                  bgcolor: card.soft,
                }}
              >
                {card.icon}
              </Box>
              <Box sx={{ minWidth: 0 }}>
                <Typography variant="h5" component="p" sx={{ lineHeight: 1.1 }}>
                  {stats[card.key]}
                </Typography>
                <Typography variant="body2" color="text.secondary" noWrap>
                  {card.label}
                </Typography>
              </Box>
            </ButtonBase>
          </Paper>
        );
      })}
    </Box>
  );
}

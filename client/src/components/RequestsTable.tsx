import {
  Box,
  Chip,
  IconButton,
  Paper,
  Skeleton,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TablePagination,
  TableRow,
  Tooltip,
  Typography,
} from '@mui/material';
import DeleteOutlineRoundedIcon from '@mui/icons-material/DeleteOutlineRounded';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import InboxOutlinedIcon from '@mui/icons-material/InboxOutlined';
import { CATEGORY_LABELS } from '../constants';
import type { RequestItem } from '../types';
import { formatDateTime, pluralizeRequests } from '../utils/format';
import { PriorityChip, StatusChip } from './Badges';

const COLUMN_COUNT = 8;
const SKELETON_ROWS = 5;

interface RequestsTableProps {
  requests: RequestItem[];
  total: number;
  page: number;
  rowsPerPage: number;
  loading: boolean;
  hasAnyRequests: boolean;
  onPageChange: (page: number) => void;
  onRowsPerPageChange: (rowsPerPage: number) => void;
  onEdit: (request: RequestItem) => void;
  onDelete: (request: RequestItem) => void;
}

export function RequestsTable({
  requests,
  total,
  page,
  rowsPerPage,
  loading,
  hasAnyRequests,
  onPageChange,
  onRowsPerPageChange,
  onEdit,
  onDelete,
}: RequestsTableProps) {
  return (
    <Paper elevation={0} sx={{ border: '1px solid', borderColor: 'divider', borderRadius: 3, overflow: 'hidden' }}>
      <Box
        sx={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 2,
          px: { xs: 2, sm: 3 },
          py: 2,
        }}
      >
        <Box>
          <Typography variant="h6" component="h2">
            Список заявок
          </Typography>
          <Typography variant="body2" color="text.secondary">
            Поиск, фильтры и сортировка применяются сразу
          </Typography>
        </Box>
        {loading ? (
          <Skeleton variant="rounded" width={96} height={28} />
        ) : (
          <Chip size="small" variant="outlined" label={`${total} ${pluralizeRequests(total)}`} />
        )}
      </Box>

      <TableContainer>
        <Table sx={{ minWidth: 1040 }} aria-label="Список заявок">
          <TableHead>
            <TableRow>
              <TableCell>Заявка</TableCell>
              <TableCell>Категория</TableCell>
              <TableCell>Автор</TableCell>
              <TableCell>Приоритет</TableCell>
              <TableCell>Статус</TableCell>
              <TableCell>Исполнитель</TableCell>
              <TableCell>Создана</TableCell>
              <TableCell align="right">Действия</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {loading ? (
              Array.from({ length: SKELETON_ROWS }).map((_, rowIndex) => (
                <TableRow key={rowIndex}>
                  {Array.from({ length: COLUMN_COUNT }).map((__, cellIndex) => (
                    <TableCell key={cellIndex}>
                      <Skeleton variant="rounded" height={28} />
                    </TableCell>
                  ))}
                </TableRow>
              ))
            ) : requests.length === 0 ? (
              <TableRow>
                <TableCell colSpan={COLUMN_COUNT} sx={{ py: 7, borderBottom: 'none' }}>
                  <Box
                    sx={{
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      textAlign: 'center',
                      gap: 0.5,
                    }}
                  >
                    <InboxOutlinedIcon sx={{ fontSize: 52, color: 'text.disabled' }} />
                    <Typography variant="h6" sx={{ mt: 1 }}>
                      Заявки не найдены
                    </Typography>
                    <Typography variant="body2" color="text.secondary">
                      {hasAnyRequests
                        ? 'Попробуйте изменить условия поиска или сбросить фильтры.'
                        : 'Создайте первую заявку – она появится в списке.'}
                    </Typography>
                  </Box>
                </TableCell>
              </TableRow>
            ) : (
              requests.map((request) => (
                <TableRow key={request.id} hover>
                  <TableCell sx={{ minWidth: 250, maxWidth: 340 }}>
                    <Typography variant="body2" sx={{ fontWeight: 600 }} color="text.primary">
                      {request.title}
                    </Typography>
                    <Typography variant="caption" color="text.secondary" sx={{ fontFamily: 'monospace' }}>
                      {request.id}
                    </Typography>
                  </TableCell>
                  <TableCell>
                    <Chip label={CATEGORY_LABELS[request.category]} size="small" variant="outlined" />
                  </TableCell>
                  <TableCell>
                    <Typography variant="body2" noWrap>
                      {request.author}
                    </Typography>
                    <Typography variant="caption" color="text.secondary" noWrap>
                      {request.department}
                    </Typography>
                  </TableCell>
                  <TableCell>
                    <PriorityChip priority={request.priority} />
                  </TableCell>
                  <TableCell>
                    <StatusChip status={request.status} />
                  </TableCell>
                  <TableCell>
                    {request.assignee ? (
                      <Typography variant="body2" noWrap>
                        {request.assignee}
                      </Typography>
                    ) : (
                      <Typography variant="body2" color="text.secondary" noWrap sx={{ fontStyle: 'italic' }}>
                        Не назначен
                      </Typography>
                    )}
                  </TableCell>
                  <TableCell>
                    <Typography variant="body2" noWrap>
                      {formatDateTime(request.createdAt)}
                    </Typography>
                  </TableCell>
                  <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                    <Tooltip title="Редактировать">
                      <IconButton
                        size="small"
                        color="primary"
                        aria-label={`Редактировать заявку ${request.id}`}
                        onClick={() => onEdit(request)}
                      >
                        <EditOutlinedIcon fontSize="small" />
                      </IconButton>
                    </Tooltip>
                    <Tooltip title="Удалить">
                      <IconButton
                        size="small"
                        color="error"
                        aria-label={`Удалить заявку ${request.id}`}
                        onClick={() => onDelete(request)}
                      >
                        <DeleteOutlineRoundedIcon fontSize="small" />
                      </IconButton>
                    </Tooltip>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </TableContainer>

      {!loading && total > 0 ? (
        <TablePagination
          component="div"
          count={total}
          page={page}
          rowsPerPage={rowsPerPage}
          rowsPerPageOptions={[5, 10, 25]}
          onPageChange={(_event, newPage) => onPageChange(newPage)}
          onRowsPerPageChange={(event) => onRowsPerPageChange(Number(event.target.value))}
          labelRowsPerPage="Строк на странице:"
          labelDisplayedRows={({ from, to, count }) => `${from}–${to} из ${count}`}
          sx={{ borderTop: '1px solid', borderColor: 'divider' }}
        />
      ) : null}
    </Paper>
  );
}

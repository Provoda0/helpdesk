import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Alert,
  AppBar,
  Box,
  Button,
  Container,
  Paper,
  Snackbar,
  Toolbar,
  Typography,
} from '@mui/material';
import AddRoundedIcon from '@mui/icons-material/AddRounded';
import SupportAgentRoundedIcon from '@mui/icons-material/SupportAgentRounded';
import { requestsApi } from './api/requestsApi';
import { ConfirmDeleteDialog } from './components/ConfirmDeleteDialog';
import { FiltersBar } from './components/FiltersBar';
import { RequestFormDialog } from './components/RequestFormDialog';
import { RequestsTable } from './components/RequestsTable';
import { StatCards } from './components/StatCards';
import type { RequestInput, RequestItem } from './types';
import type { SortOption, StatusFilter } from './utils/requestFilters';
import { DEFAULT_FILTERS, filterRequests, sortRequests, type RequestFilters } from './utils/requestFilters';

interface Notice {
  message: string;
  severity: 'success' | 'error';
}

function App() {
  const [requests, setRequests] = useState<RequestItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [filters, setFilters] = useState<RequestFilters>(DEFAULT_FILTERS);
  const [sort, setSort] = useState<SortOption>('created_desc');
  const [page, setPage] = useState(0);
  const [rowsPerPage, setRowsPerPage] = useState(5);

  const [formOpen, setFormOpen] = useState(false);
  const [editingRequest, setEditingRequest] = useState<RequestItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<RequestItem | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);

  const loadRequests = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const data = await requestsApi.getAll();
      setRequests(data);
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : 'Не удалось загрузить заявки');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadRequests();
  }, [loadRequests]);

  useEffect(() => {
    setPage(0);
  }, [filters, sort, rowsPerPage]);

  const stats = useMemo(() => {
    const result: Record<StatusFilter, number> = { all: requests.length, new: 0, in_progress: 0, done: 0, rejected: 0 };
    for (const item of requests) {
      result[item.status] += 1;
    }
    return result;
  }, [requests]);

  const visibleRequests = useMemo(
    () => sortRequests(filterRequests(requests, filters), sort),
    [requests, filters, sort],
  );

  const pagedRequests = useMemo(
    () => visibleRequests.slice(page * rowsPerPage, page * rowsPerPage + rowsPerPage),
    [visibleRequests, page, rowsPerPage],
  );

  useEffect(() => {
    const maxPage = Math.max(0, Math.ceil(visibleRequests.length / rowsPerPage) - 1);
    if (page > maxPage) setPage(maxPage);
  }, [page, rowsPerPage, visibleRequests.length]);

  const hasActiveFilters =
    filters.search.trim() !== '' ||
    filters.status !== 'all' ||
    filters.priority !== 'all' ||
    filters.category !== 'all';

  function updateFilters(patch: Partial<RequestFilters>) {
    setFilters((previous) => ({ ...previous, ...patch }));
  }

  function handleStatSelect(status: StatusFilter) {
    updateFilters({ status });
  }

  function openCreateForm() {
    setEditingRequest(null);
    setFormOpen(true);
  }

  function openEditForm(request: RequestItem) {
    setEditingRequest(request);
    setFormOpen(true);
  }

  async function handleSaveRequest(values: RequestInput) {
    if (editingRequest) {
      const updated = await requestsApi.update(editingRequest.id, values);
      setRequests((previous) => previous.map((item) => (item.id === updated.id ? updated : item)));
      setNotice({ severity: 'success', message: `Изменения в заявке ${updated.id} сохранены` });
      return;
    }

    const created = await requestsApi.create(values);
    setRequests((previous) => [created, ...previous]);
    setNotice({ severity: 'success', message: `Заявка ${created.id} создана` });
  }

  async function handleDeleteRequest() {
    if (!deleteTarget) return;

    setDeleting(true);
    try {
      await requestsApi.remove(deleteTarget.id);
      setRequests((previous) => previous.filter((item) => item.id !== deleteTarget.id));
      setNotice({ severity: 'success', message: `Заявка ${deleteTarget.id} удалена` });
      setDeleteTarget(null);
    } catch (error) {
      setNotice({
        severity: 'error',
        message: error instanceof Error ? error.message : 'Не удалось удалить заявку',
      });
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  }

  return (
    <Box sx={{ minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
      <AppBar
        position="sticky"
        color="inherit"
        elevation={0}
        sx={{ bgcolor: 'background.paper', borderBottom: '1px solid', borderColor: 'divider' }}
      >
        <Container maxWidth="xl">
          <Toolbar disableGutters sx={{ gap: 1.5, py: 1 }}>
            <Box
              sx={{
                width: 40,
                height: 40,
                borderRadius: 2,
                background: 'linear-gradient(135deg, #2563eb 0%, #7c3aed 100%)',
                color: '#fff',
                display: 'grid',
                placeItems: 'center',
                flexShrink: 0,
              }}
            >
              <SupportAgentRoundedIcon />
            </Box>
            <Box sx={{ flexGrow: 1, minWidth: 0 }}>
              <Typography variant="h6" component="h1" sx={{ lineHeight: 1.2 }}>
                HelpDesk
              </Typography>
              <Typography
                variant="caption"
                color="text.secondary"
                sx={{ display: { xs: 'none', sm: 'block' } }}
              >
                Внутренние заявки сотрудников
              </Typography>
            </Box>
            <Button variant="contained" startIcon={<AddRoundedIcon />} onClick={openCreateForm}>
              Новая заявка
            </Button>
          </Toolbar>
        </Container>
      </AppBar>

      <Container maxWidth="xl" component="main" sx={{ py: { xs: 3, md: 4 }, flexGrow: 1 }}>
        <Box sx={{ mb: 3 }}>
          <Typography variant="h4" sx={{ fontSize: { xs: 24, sm: 30 } }}>
            Заявки сотрудников
          </Typography>
          <Typography color="text.secondary" sx={{ mt: 0.5 }}>
            Справочник внутренних обращений: доступы, техника, ПО и документы.
          </Typography>
        </Box>

        <StatCards stats={stats} activeStatus={filters.status} onSelect={handleStatSelect} />

        <FiltersBar
          filters={filters}
          sort={sort}
          hasActiveFilters={hasActiveFilters}
          onChange={updateFilters}
          onSortChange={setSort}
          onReset={() => setFilters(DEFAULT_FILTERS)}
        />

        {loadError ? (
          <Alert
            severity="error"
            action={
              <Button color="inherit" size="small" onClick={() => void loadRequests()}>
                Повторить
              </Button>
            }
            sx={{ borderRadius: 2 }}
          >
            {loadError}
          </Alert>
        ) : (
          <RequestsTable
            requests={pagedRequests}
            total={visibleRequests.length}
            page={page}
            rowsPerPage={rowsPerPage}
            loading={loading}
            hasAnyRequests={requests.length > 0}
            onPageChange={setPage}
            onRowsPerPageChange={setRowsPerPage}
            onEdit={openEditForm}
            onDelete={setDeleteTarget}
          />
        )}

        <Box sx={{ mt: 4, display: 'flex', justifyContent: 'center' }}>
          <Paper
            elevation={0}
            sx={{
              px: 2,
              py: 1,
              borderRadius: 999,
              border: '1px solid',
              borderColor: 'divider',
              bgcolor: 'background.paper',
            }}
          >
            <Typography variant="caption" color="text.secondary">
              Учебный проект · React + TypeScript + MUI · Node.js + Express · REST API
            </Typography>
          </Paper>
        </Box>
      </Container>

      <RequestFormDialog
        open={formOpen}
        request={editingRequest}
        onClose={() => setFormOpen(false)}
        onSubmit={handleSaveRequest}
      />

      <ConfirmDeleteDialog
        request={deleteTarget}
        deleting={deleting}
        onClose={() => {
          if (!deleting) setDeleteTarget(null);
        }}
        onConfirm={() => void handleDeleteRequest()}
      />

      <Snackbar
        open={Boolean(notice)}
        autoHideDuration={4000}
        onClose={() => setNotice(null)}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
      >
        <Alert
          severity={notice?.severity ?? 'success'}
          variant="filled"
          onClose={() => setNotice(null)}
          sx={{ width: '100%' }}
        >
          {notice?.message}
        </Alert>
      </Snackbar>
    </Box>
  );
}

export default App;

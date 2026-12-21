import { useEffect, useState, type FormEvent } from 'react';
import {
  Alert,
  Box,
  Button,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  MenuItem,
  TextField,
  Typography,
} from '@mui/material';
import CloseRoundedIcon from '@mui/icons-material/CloseRounded';
import { ApiError } from '../api/requestsApi';
import { CATEGORY_LABELS, PRIORITY_META, STATUS_META } from '../constants';
import {
  CATEGORIES,
  PRIORITIES,
  STATUSES,
  type RequestCategory,
  type RequestInput,
  type RequestItem,
  type RequestPriority,
  type RequestStatus,
} from '../types';
import { normalizeRequestInput, validateRequestForm, type RequestFormErrors } from '../utils/validation';

interface RequestFormDialogProps {
  open: boolean;
  /** null — создание новой заявки, иначе — редактирование переданной. */
  request: RequestItem | null;
  onClose: () => void;
  onSubmit: (values: RequestInput) => Promise<void>;
}

function createEmptyForm(): RequestInput {
  return {
    title: '',
    description: '',
    author: '',
    department: '',
    assignee: '',
    category: 'other',
    priority: 'medium',
    status: 'new',
  };
}

function toFormValues(request: RequestItem): RequestInput {
  return {
    title: request.title,
    description: request.description,
    author: request.author,
    department: request.department,
    assignee: request.assignee,
    category: request.category,
    priority: request.priority,
    status: request.status,
  };
}

export function RequestFormDialog({ open, request, onClose, onSubmit }: RequestFormDialogProps) {
  const [values, setValues] = useState<RequestInput>(createEmptyForm);
  const [errors, setErrors] = useState<RequestFormErrors>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setValues(request ? toFormValues(request) : createEmptyForm());
    setErrors({});
    setSubmitError(null);
    setSaving(false);
  }, [open, request]);

  function updateField<K extends keyof RequestInput>(field: K, value: RequestInput[K]) {
    setValues((previous) => ({ ...previous, [field]: value }));
    setErrors((previous) => {
      if (!previous[field]) return previous;
      const next = { ...previous };
      delete next[field];
      return next;
    });
  }

  function handleClose() {
    if (!saving) onClose();
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const validationErrors = validateRequestForm(values);
    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      setSubmitError(null);
      return;
    }

    setSaving(true);
    setSubmitError(null);

    try {
      await onSubmit(normalizeRequestInput(values));
      onClose();
    } catch (error) {
      if (error instanceof ApiError && error.errors.length > 0) {
        const serverErrors: RequestFormErrors = {};
        for (const item of error.errors) {
          if (item.field in values) {
            serverErrors[item.field as keyof RequestInput] = item.message;
          }
        }
        if (Object.keys(serverErrors).length > 0) setErrors(serverErrors);
      }
      setSubmitError(error instanceof Error ? error.message : 'Не удалось сохранить заявку');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog
      open={open}
      onClose={handleClose}
      fullWidth
      maxWidth="sm"
      aria-labelledby="request-form-title"
      slotProps={{ paper: { sx: { borderRadius: 3 } } }}
    >
      <Box component="form" onSubmit={handleSubmit} noValidate>
        <DialogTitle
          id="request-form-title"
          sx={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 2, pb: 1.5 }}
        >
          <Box>
            <Typography variant="h6" component="span" sx={{ display: 'block' }}>
              {request ? 'Редактировать заявку' : 'Новая заявка'}
            </Typography>
            <Typography variant="body2" color="text.secondary">
              {request
                ? `Код заявки: ${request.id}`
                : 'Опишите проблему или задачу — заявка появится в общем списке.'}
            </Typography>
          </Box>
          <IconButton aria-label="Закрыть окно" onClick={handleClose} disabled={saving} size="small">
            <CloseRoundedIcon />
          </IconButton>
        </DialogTitle>

        <DialogContent dividers sx={{ pt: 2.5 }}>
          {submitError ? (
            <Alert severity="error" sx={{ mb: 2 }}>
              {submitError}
            </Alert>
          ) : null}

          <Box
            sx={{
              display: 'grid',
              gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' },
              gap: 2,
            }}
          >
            <Box sx={{ gridColumn: { sm: '1 / -1' } }}>
              <TextField
                label="Название"
                value={values.title}
                onChange={(event) => updateField('title', event.target.value)}
                error={Boolean(errors.title)}
                helperText={errors.title ?? 'Коротко опишите суть обращения'}
                required
                fullWidth
                autoFocus
                slotProps={{ htmlInput: { maxLength: 120 } }}
              />
            </Box>

            <Box sx={{ gridColumn: { sm: '1 / -1' } }}>
              <TextField
                label="Описание"
                value={values.description}
                onChange={(event) => updateField('description', event.target.value)}
                error={Boolean(errors.description)}
                helperText={errors.description ?? 'Необязательно'}
                multiline
                minRows={3}
                fullWidth
                slotProps={{ htmlInput: { maxLength: 1000 } }}
              />
            </Box>

            <TextField
              label="Автор"
              value={values.author}
              onChange={(event) => updateField('author', event.target.value)}
              error={Boolean(errors.author)}
              helperText={errors.author}
              required
              fullWidth
              slotProps={{ htmlInput: { maxLength: 80 } }}
            />

            <TextField
              label="Отдел"
              value={values.department}
              onChange={(event) => updateField('department', event.target.value)}
              error={Boolean(errors.department)}
              helperText={errors.department}
              required
              fullWidth
              slotProps={{ htmlInput: { maxLength: 80 } }}
            />

            <TextField
              select
              label="Категория"
              value={values.category}
              onChange={(event) => updateField('category', event.target.value as RequestCategory)}
              fullWidth
            >
              {CATEGORIES.map((category) => (
                <MenuItem key={category} value={category}>
                  {CATEGORY_LABELS[category]}
                </MenuItem>
              ))}
            </TextField>

            <TextField
              select
              label="Приоритет"
              value={values.priority}
              onChange={(event) => updateField('priority', event.target.value as RequestPriority)}
              fullWidth
            >
              {PRIORITIES.map((priority) => (
                <MenuItem key={priority} value={priority}>
                  {PRIORITY_META[priority].label}
                </MenuItem>
              ))}
            </TextField>

            <TextField
              label="Исполнитель"
              value={values.assignee}
              onChange={(event) => updateField('assignee', event.target.value)}
              error={Boolean(errors.assignee)}
              helperText={errors.assignee ?? 'Необязательно'}
              fullWidth
              slotProps={{ htmlInput: { maxLength: 80 } }}
            />

            <TextField
              select
              label="Статус"
              value={values.status}
              onChange={(event) => updateField('status', event.target.value as RequestStatus)}
              fullWidth
            >
              {STATUSES.map((status) => (
                <MenuItem key={status} value={status}>
                  {STATUS_META[status].label}
                </MenuItem>
              ))}
            </TextField>
          </Box>
        </DialogContent>

        <DialogActions sx={{ px: 3, py: 2 }}>
          <Button onClick={handleClose} disabled={saving} color="inherit">
            Отмена
          </Button>
          <Button
            type="submit"
            variant="contained"
            disabled={saving}
            startIcon={saving ? <CircularProgress size={16} color="inherit" /> : null}
          >
            {saving ? 'Сохранение...' : request ? 'Сохранить изменения' : 'Создать заявку'}
          </Button>
        </DialogActions>
      </Box>
    </Dialog>
  );
}

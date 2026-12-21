import {
  Alert,
  Box,
  Button,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Typography,
} from '@mui/material';
import type { RequestItem } from '../types';

interface ConfirmDeleteDialogProps {
  request: RequestItem | null;
  deleting: boolean;
  onClose: () => void;
  onConfirm: () => void;
}

export function ConfirmDeleteDialog({ request, deleting, onClose, onConfirm }: ConfirmDeleteDialogProps) {
  return (
    <Dialog
      open={Boolean(request)}
      onClose={deleting ? undefined : onClose}
      fullWidth
      maxWidth="xs"
      aria-labelledby="delete-dialog-title"
      slotProps={{ paper: { sx: { borderRadius: 3 } } }}
    >
      <DialogTitle id="delete-dialog-title">Удалить заявку?</DialogTitle>
      <DialogContent>
        {request ? (
          <Box sx={{ display: 'grid', gap: 1.5 }}>
            <Typography variant="body2" color="text.secondary">
              Заявка будет удалена без возможности восстановления.
            </Typography>
            <Alert severity="warning" variant="outlined">
              {request.id} – {request.title}
            </Alert>
          </Box>
        ) : null}
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2.5 }}>
        <Button onClick={onClose} disabled={deleting} color="inherit">
          Отмена
        </Button>
        <Button
          onClick={onConfirm}
          disabled={deleting}
          color="error"
          variant="contained"
          startIcon={deleting ? <CircularProgress size={16} color="inherit" /> : null}
        >
          {deleting ? 'Удаление...' : 'Удалить'}
        </Button>
      </DialogActions>
    </Dialog>
  );
}

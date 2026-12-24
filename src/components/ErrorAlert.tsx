import { Alert, Button, List } from '@chakra-ui/react';
import { ApiError, useApiErrorMessage } from '@team6083/ui';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { fieldIssues, isVersionConflict, type FieldIssue } from '../api/errors';

interface Props {
  error: unknown;
  /** The field errors to list; a form passes only those it has no field for. All of them by default. */
  issues?: FieldIssue[];
  /** After a version conflict: replaces what the user is working from with the latest data. */
  onLoadLatest?: () => void;
  loadingLatest?: boolean;
  /** Tries a failed read again. */
  onRetry?: () => void;
  /** What the error is about, e.g. the BOM lines in the way. */
  children?: ReactNode;
}

/** An error the user has to see, in their language: never the server's English text. */
export function ErrorAlert({ error, issues, onLoadLatest, loadingLatest, onRetry, children }: Props) {
  const { t, i18n } = useTranslation();
  const standard = useApiErrorMessage();
  if (!error) return null;
  const conflict = isVersionConflict(error);
  const code = error instanceof ApiError ? `errors.${error.code}` : '';
  const text = conflict
    ? t(onLoadLatest ? 'errors.version_conflict' : 'errors.busy')
    : code && i18n.exists(code)
      ? t(code)
      : standard(error instanceof ApiError ? new ApiError(error.status, error.code, '', {}) : error);
  const listed = issues ?? fieldIssues(error);
  return (
    <Alert.Root status="error" role="alert">
      <Alert.Indicator />
      <Alert.Content>
        <Alert.Description>{text}</Alert.Description>
        {listed.length > 0 && (
          <List.Root textStyle="sm" ps="4">
            {listed.map((i) => (
              <List.Item key={i.field}>{i.field}: {t([`fieldCodes.${i.code}`, 'fieldCodes.invalid'])}</List.Item>
            ))}
          </List.Root>
        )}
        {children}
      </Alert.Content>
      {conflict && onLoadLatest && (
        <Button size="sm" variant="outline" alignSelf="center" loading={loadingLatest} onClick={onLoadLatest}>{t('actions.loadLatest')}</Button>
      )}
      {!conflict && onRetry && (
        <Button size="sm" variant="outline" alignSelf="center" onClick={onRetry}>{t('actions.retry')}</Button>
      )}
    </Alert.Root>
  );
}

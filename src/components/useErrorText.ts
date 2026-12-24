import { ApiError, useApiErrorMessage } from '@team6083/ui';
import { useTranslation } from 'react-i18next';

/** What an error means, in the user's language: never the server's English text. */
export function useErrorText() {
  const { t, i18n } = useTranslation();
  const standard = useApiErrorMessage();
  return (error: unknown): string => {
    if (!(error instanceof ApiError)) return standard(error);
    const code = `errors.${error.code}`;
    return i18n.exists(code) ? t(code) : standard(new ApiError(error.status, error.code, '', {}));
  };
}

import { ApiError, useApiErrorMessage } from '@team6083/ui';
import { createContext, useContext } from 'react';
import { useTranslation } from 'react-i18next';

/** The i18n namespace whose `errors` go before the common ones, for pages of a backend that means something else by a code. */
export const ErrorTextsContext = createContext<string>('common');

/** What an error means, in the user's language: never the server's English text. */
export function useErrorText() {
  const { t, i18n } = useTranslation();
  const namespace = useContext(ErrorTextsContext);
  const standard = useApiErrorMessage();
  return (error: unknown): string => {
    if (!(error instanceof ApiError)) return standard(error);
    const code = [`${namespace}:errors.${error.code}`, `common:errors.${error.code}`].find((key) => i18n.exists(key));
    return code ? t(code) : standard(new ApiError(error.status, error.code, '', {}));
  };
}

import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import type { FieldValues, Path, UseFormReturn } from 'react-hook-form';
import { z } from 'zod';
import { fieldIssues, type FieldIssue } from '../../api/errors';

/*
 * Forms are react-hook-form with a zod schema. Schema messages are i18n keys; useFieldError translates them. The
 * field errors of the server's invalid_request are put on the fields of the same name.
 */

/** A required text; the API refuses surrounding whitespace, so it is trimmed. */
export const requiredText = (max: number) => z.string().trim().min(1, 'common:fieldCodes.required').max(max, 'common:fieldCodes.too_long');
export const optionalText = (max: number) => z.string().trim().max(max, 'common:fieldCodes.too_long');

const inRange = (min: number, max: number) => (v: string) => /^\d+$/.test(v) && Number(v) >= min && Number(v) <= max;

/** A whole number typed as text. */
export const wholeNumber = (min: number, max: number) =>
  z.string().trim().min(1, 'common:fieldCodes.required').refine((v) => !v || inRange(min, max)(v), 'common:fieldCodes.out_of_range');
/** The same, or nothing. */
export const optionalWholeNumber = (min: number, max: number) =>
  z.string().trim().refine((v) => !v || inRange(min, max)(v), 'common:fieldCodes.out_of_range');

export function useFieldError() {
  const { t } = useTranslation();
  return (e: { message?: string } | undefined) => (e?.message ? t(e.message) : undefined);
}

/** Puts the server's field errors on the form; returns the ones the form has no field for. */
export function useServerFieldErrors<T extends FieldValues>(form: UseFormReturn<T>, error: unknown): FieldIssue[] {
  const names = Object.keys(form.getValues());
  const { setError } = form;
  const { i18n } = useTranslation();
  useEffect(() => {
    for (const issue of fieldIssues(error)) {
      const key = `common:fieldCodes.${issue.code}`;
      if (issue.field in form.getValues()) setError(issue.field as Path<T>, { type: 'server', message: i18n.exists(key) ? key : 'common:fieldCodes.invalid' });
    }
  }, [error, form, setError, i18n]);
  return fieldIssues(error).filter((i) => !names.includes(i.field));
}

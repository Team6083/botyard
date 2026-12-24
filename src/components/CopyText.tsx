import { HStack, IconButton, Text } from '@chakra-ui/react';
import { toaster } from '@team6083/ui';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { LuCheck, LuCopy } from 'react-icons/lu';

/** A value people paste elsewhere, with a button that copies it. `label` names the value for screen readers. */
export function CopyText({ value, label }: { value: string; label: string }) {
  const { t } = useTranslation();
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 1500);
    return () => clearTimeout(timer);
  }, [copied]);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
    } catch {
      toaster.error({ title: t('copyFailed') });
    }
  };
  return (
    <HStack gap="1" as="span" display="inline-flex">
      <Text as="span" fontFamily="mono" textStyle="sm" wordBreak="break-word">{value}</Text>
      <IconButton size="2xs" variant="ghost" aria-label={t(copied ? 'copied' : 'actions.copy', { what: label })} onClick={() => void copy()}>
        {copied ? <LuCheck /> : <LuCopy />}
      </IconButton>
    </HStack>
  );
}

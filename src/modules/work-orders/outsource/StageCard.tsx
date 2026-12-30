import { Button, Card, HStack, Menu, Portal, Stack, Text } from '@chakra-ui/react';
import { FactList, TitleBar } from '@team6083/ui';
import { useTranslation } from 'react-i18next';
import { LuArrowRight, LuChevronDown, LuPackageCheck } from 'react-icons/lu';
import type { OutsourceJob } from '../../../api/work-orders/client';
import type { Viewer } from '../rules';
import { useTexts } from '../texts';
import { moveKind, nextStage, stagesFor, type SettableStage } from './rules';

/** When each stage was reached; the first one has no time, and the last ones follow from the work orders. */
const TIMES = [
  ['design_sent', 'designSentAt'],
  ['quoted', 'quotedAt'],
  ['confirmed', 'confirmedAt'],
  ['material_sent', 'materialSentAt'],
  ['making', 'startedAt'],
  ['ready', 'readyAt'],
  ['received', 'receivedAt'],
] as const;

interface Props {
  job: OutsourceJob;
  viewer: Viewer;
  onStage: (to: SettableStage) => void;
  /** Missing when no parts can be received. */
  onReceive?: () => void;
}

/** How far the vendor is, the usual next step, and the other ones. */
export function StageCard({ job, viewer, onStage, onReceive }: Props) {
  const { t } = useTranslation('work-orders');
  const { known, time } = useTexts();
  const next = nextStage(job, viewer);
  const others = stagesFor(job, viewer).filter((s) => s !== next);
  const isBack = (to: SettableStage) => ['back', 'revert'].includes(moveKind(job.stage, to));
  const groups = [
    { key: 'skipTo', stages: others.filter((s) => !isBack(s)) },
    { key: 'backTo', stages: others.filter(isBack) },
  ] as const;
  return (
    <Card.Root as="section">
      <Card.Body>
        <Stack gap="4">
          <TitleBar title={t('outsource.stage')} />
          <FactList
            minChildWidth={{ base: '9rem', md: '11rem' }}
            items={TIMES.map(([stage, field]) => {
              const at = job.stageTimes[field];
              return { label: known('stage', stage), value: at ? time(at) : <Text color="fg.muted">—</Text> };
            })}
          />
          {(next || others.length > 0 || onReceive) && (
            <HStack wrap="wrap">
              {next && (
                <Button size="sm" onClick={() => onStage(next)}>
                  {t('outsource.next', { stage: known('stage', next) })}
                  <LuArrowRight />
                </Button>
              )}
              {onReceive && (
                <Button size="sm" variant={job.stage === 'ready' ? undefined : 'outline'} onClick={onReceive}>
                  <LuPackageCheck />
                  {t('outsource.receive')}
                </Button>
              )}
              {others.length > 0 && (
                <Menu.Root>
                  <Menu.Trigger asChild>
                    <Button size="sm" variant="outline">
                      {t('outsource.otherStage')}
                      <LuChevronDown />
                    </Button>
                  </Menu.Trigger>
                  <Portal>
                    <Menu.Positioner>
                      <Menu.Content>
                        {groups.map(({ key, stages }) => stages.length > 0 && (
                          <Menu.ItemGroup key={key}>
                            <Menu.ItemGroupLabel>{t(`outsource.${key}`)}</Menu.ItemGroupLabel>
                            {stages.map((s) => <Menu.Item key={s} value={s} onSelect={() => onStage(s)}>{known('stage', s)}</Menu.Item>)}
                          </Menu.ItemGroup>
                        ))}
                      </Menu.Content>
                    </Menu.Positioner>
                  </Portal>
                </Menu.Root>
              )}
            </HStack>
          )}
        </Stack>
      </Card.Body>
    </Card.Root>
  );
}

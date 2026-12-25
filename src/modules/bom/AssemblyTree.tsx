import { Badge, Box, HStack, Icon, IconButton, Input, Link as ChakraLink, Stack, Text } from '@chakra-ui/react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { LuChevronDown, LuChevronRight, LuTriangleAlert } from 'react-icons/lu';
import { Link } from 'react-router';
import type { BomLine, Item } from '../../api/part-numbers/client';
import { matchesText, subtreeIds, treeRows } from '../parts/tree';
import { useProject } from '../projects/useProject';
import { assemblyBomPath } from './paths';

export interface AssemblyTreeProps {
  assemblies: Item[];
  lines: BomLine[];
  selected: Item;
  collapsed: ReadonlySet<string>;
  onToggle: (id: string) => void;
  /** An assembly was chosen. */
  onChoose?: () => void;
}

const NONE: ReadonlySet<string> = new Set();

/** The assemblies as a tree that folds, with a box that narrows it by name or part number. */
export function AssemblyTree({ assemblies, lines, selected, collapsed, onToggle, onChoose }: AssemblyTreeProps) {
  const { t } = useTranslation('bom');
  const project = useProject();
  const [text, setText] = useState('');
  const narrowed = text.trim() !== '';
  // An obsolete assembly shows only while it still has lines to clean up.
  const rows = treeRows(
    assemblies,
    (a) => (a.status === 'active' || lines.some((l) => l.parentItemId === a.id)) && matchesText(a, text),
    // A search shows every match.
    narrowed ? NONE : collapsed,
  );
  return (
    <Stack as="nav" aria-label={t('assemblies')} gap="2" minH="0" flex="1">
      <Input
        size="sm" type="search" flexShrink={0} value={text} onChange={(e) => setText(e.currentTarget.value)}
        placeholder={t('findAssembly')} aria-label={t('findAssembly')}
      />
      <Stack as="ul" listStyleType="none" gap="1" overflowY="auto" minH="0" p="0.5">
        {rows.map(({ item, depth, hasChildren }) => {
          const current = item.id === selected.id;
          const folded = !narrowed && collapsed.has(item.id);
          const own = lines.filter((l) => l.parentItemId === item.id);
          // What is folded away must not hide that something in it needs fixing.
          const covers = folded ? subtreeIds(assemblies, item.id) : null;
          const problem = (covers ? lines.filter((l) => covers.has(l.parentItemId)) : own).some((l) => l.problems.length > 0);
          return (
            <HStack key={item.id} as="li" gap="1" align="start" ps={`${depth * 0.75}rem`}>
              {hasChildren && !narrowed ? (
                <IconButton
                  size="2xs" variant="ghost" mt="0.5" aria-expanded={!folded} _expanded={{ bg: 'transparent' }} _hover={{ bg: 'bg.muted' }}
                  aria-label={t(folded ? 'parts:expand' : 'parts:collapse', { name: item.name })} onClick={() => onToggle(item.id)}
                >
                  {folded ? <LuChevronRight /> : <LuChevronDown />}
                </IconButton>
              ) : <Box w="6" flexShrink={0} />}
              <ChakraLink
                asChild flex="1" minW="0" px="2" py="1" gap="2" rounded="l2" textStyle="sm"
                fontWeight={current ? 'semibold' : undefined} bg={current ? 'bg.emphasized' : undefined}
                _hover={{ textDecoration: 'none', bg: current ? 'bg.emphasized' : 'bg.muted' }}
              >
                <Link to={assemblyBomPath(project, item)} aria-current={current ? 'page' : undefined} onClick={onChoose}>
                  <Text as="span" minW="0" overflowWrap="anywhere">{item.name}</Text>
                  {problem && <Icon color="orange.fg" flexShrink={0} aria-label={t('hasProblems')}><LuTriangleAlert /></Icon>}
                  {own.length > 0 && <Badge ms="auto" flexShrink={0}>{own.length}</Badge>}
                </Link>
              </ChakraLink>
            </HStack>
          );
        })}
      </Stack>
      {rows.length === 0 && <Text role="status" textStyle="sm" color="fg.muted" px="2">{t('common:noMatches')}</Text>}
    </Stack>
  );
}

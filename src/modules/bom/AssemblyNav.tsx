import { Box, Button, CloseButton, Drawer, Flex, HStack, IconButton, Portal, Text } from '@chakra-ui/react';
import { useState, type ReactNode, type Ref } from 'react';
import { useTranslation } from 'react-i18next';
import { LuListTree, LuPanelLeftClose } from 'react-icons/lu';
import type { BomLine, Item } from '../../api/part-numbers/client';
import { AssemblyRail } from './AssemblyRail';
import { AssemblyTree, type AssemblyTreeProps } from './AssemblyTree';
import { useSidebarPin } from './useSidebarPin';

/**
 * The assemblies to choose from. From the `lg` breakpoint up they are docked beside the lines while pinned and in a
 * narrow rail otherwise; below it they are in a drawer. What is folded stays so in all three.
 */
export function AssemblyNav({ assemblies, lines, selected }: { assemblies: Item[]; lines: BomLine[]; selected: Item }) {
  const { t } = useTranslation('bom');
  const { pinned, pin, unpin, openerRef, unpinRef } = useSidebarPin();
  // The assemblies above the chosen one unfold when it is chosen; they can be folded again afterwards.
  const [state, setState] = useState<{ chosen: string; collapsed: ReadonlySet<string> }>({ chosen: selected.id, collapsed: new Set() });
  if (state.chosen !== selected.id) {
    const collapsed = new Set(state.collapsed);
    for (let at = selected.parentId; at; at = assemblies.find((a) => a.id === at)?.parentId ?? null) collapsed.delete(at);
    setState({ chosen: selected.id, collapsed });
  }
  const onToggle = (id: string) =>
    setState((s) => {
      const collapsed = new Set(s.collapsed);
      if (!collapsed.delete(id)) collapsed.add(id);
      return { ...s, collapsed };
    });
  const tree: AssemblyTreeProps = { assemblies, lines, selected, collapsed: state.collapsed, onToggle };
  return (
    <>
      {pinned ? (
        // It stays on screen and scrolls by itself. Its height leaves room for the footer, which would otherwise push it off the top.
        <Flex hideBelow="lg" direction="column" gap="2" w="56" flexShrink={0} position="sticky" top="4" maxH="calc(100dvh - 7rem)">
          <AssemblyNavHeader ref={unpinRef} label={t('unpinAssemblies')} icon={<LuPanelLeftClose />} onClick={unpin} />
          <AssemblyTree {...tree} />
        </Flex>
      ) : (
        <AssemblyRail {...tree} openerRef={openerRef} onPin={pin} />
      )}
      <AssemblyDrawer {...tree} />
    </>
  );
}

/** The title over the tree on a wide screen, with the button that docks or undocks it. */
export function AssemblyNavHeader({ label, icon, onClick, ref }: { label: string; icon: ReactNode; onClick: () => void; ref?: Ref<HTMLButtonElement> }) {
  const { t } = useTranslation('bom');
  return (
    <HStack justify="space-between" flexShrink={0} ps="0.5">
      <Text textStyle="sm" fontWeight="semibold">{t('assemblies')}</Text>
      <IconButton ref={ref} size="xs" variant="ghost" aria-label={label} title={label} onClick={onClick}>{icon}</IconButton>
    </HStack>
  );
}

/** Closes once an assembly is chosen. */
function AssemblyDrawer(props: AssemblyTreeProps) {
  const { t } = useTranslation('bom');
  const [open, setOpen] = useState(false);
  return (
    <Box hideFrom="lg">
      <Drawer.Root size="xs" placement="start" open={open} onOpenChange={(e) => setOpen(e.open)} lazyMount unmountOnExit>
        <Drawer.Trigger asChild>
          <Button size="sm" variant="outline"><LuListTree />{t('assemblies')}</Button>
        </Drawer.Trigger>
        <Portal>
          <Drawer.Backdrop />
          <Drawer.Positioner>
            <Drawer.Content>
              <Drawer.Header><Drawer.Title>{t('assemblies')}</Drawer.Title></Drawer.Header>
              <Drawer.Body display="flex" flexDirection="column" minH="0" overflow="hidden">
                <AssemblyTree {...props} onChoose={() => setOpen(false)} />
              </Drawer.Body>
              <Drawer.CloseTrigger asChild><CloseButton size="sm" aria-label={t('common:actions.close')} /></Drawer.CloseTrigger>
            </Drawer.Content>
          </Drawer.Positioner>
        </Portal>
      </Drawer.Root>
    </Box>
  );
}

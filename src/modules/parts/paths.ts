import type { Item } from '../../api/part-numbers/client';
import { projectPath } from '../projects/paths';

type ProjectKey = Parameters<typeof projectPath>[0];

export const partsPath = (project: ProjectKey) => `${projectPath(project)}/parts`;
export const itemPath = (project: ProjectKey, item: Pick<Item, 'code'>) => `${partsPath(project)}/${encodeURIComponent(item.code)}`;

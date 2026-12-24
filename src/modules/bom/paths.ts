import { projectPath } from '../projects/paths';

type ProjectKey = Parameters<typeof projectPath>[0];

export const bomPath = (project: ProjectKey) => `${projectPath(project)}/bom`;
/** The lines of one assembly. */
export const assemblyBomPath = (project: ProjectKey, assembly: { code: string }) => `${bomPath(project)}?assembly=${encodeURIComponent(assembly.code)}`;
export const releasePath = (project: ProjectKey, releaseNo: number) => `${bomPath(project)}/releases/${releaseNo}`;

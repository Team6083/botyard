import { projectPath } from '../projects/paths';

type ProjectKey = Parameters<typeof projectPath>[0];

export const bomPath = (project: ProjectKey) => `${projectPath(project)}/bom`;
/** The lines of one assembly. */
export const assemblyBomPath = (project: ProjectKey, assembly: { code: string }) => `${bomPath(project)}?assembly=${encodeURIComponent(assembly.code)}`;
/** "v3.1 Before regionals". */
export const releaseName = (r: { releaseNo: string; label: string }) => (r.label ? `v${r.releaseNo} ${r.label}` : `v${r.releaseNo}`);
export const releasePath = (project: ProjectKey, releaseNo: string) => `${bomPath(project)}/releases/${releaseNo}`;
/** Where a share link leads: one release, for anyone who has the address. */
export const sharedReleasePath = (token: string) => `/shared/bom-releases/${encodeURIComponent(token)}`;

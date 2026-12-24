import { Navigate } from 'react-router';
import type { ProjectTab } from '../types';
import { projectPath } from './paths';
import { useProject } from './useProject';

/** The bare project URL opens the first tab. */
export function ProjectHome({ tabs }: { tabs: ProjectTab[] }) {
  const project = useProject();
  return <Navigate replace to={`${projectPath(project)}/${tabs[0]!.path}`} />;
}

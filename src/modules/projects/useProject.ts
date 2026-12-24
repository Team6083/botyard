import { createContext, useContext } from 'react';
import type { Project, Scope } from '../../api/part-numbers/client';

export const ProjectContext = createContext<Project | null>(null);

/** The project of the current page, inside a project tab. */
export function useProject(): Project {
  const project = useContext(ProjectContext);
  if (!project) throw new Error('useProject used outside ProjectLayout');
  return project;
}

/** Whether the server lets the user do this on the project; the only thing that decides which actions are shown. */
export function useCan(scope: Scope): boolean {
  return useProject().myScopes.includes(scope);
}

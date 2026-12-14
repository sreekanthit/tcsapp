/**
 * Saves the design open in the designer as a Project (create or update),
 * including a small 3D thumbnail.
 */
import { useCallback } from 'react';
import { useAppDispatch, useAppSelector } from './store';
import { saveProject } from '../features/projects/projectsSlice';
import { designerActions } from '../features/wardrobe/designerSlice';
import { viewerApi } from '../three/controls/viewerApi';
import { uid } from '../utils/id';
import type { Project } from '../types';

export function useSaveDesign() {
  const dispatch = useAppDispatch();
  const d = useAppSelector((s) => s.designer);
  const projects = useAppSelector((s) => s.projects.items);

  return useCallback(
    async (customerIdOverride?: string): Promise<Project> => {
      const customerId = customerIdOverride ?? d.customerId;
      if (!customerId) throw new Error('Choose a customer first');
      if (!d.projectName.trim()) throw new Error('Give the project a name');
      const existing = d.projectId ? projects.find((p) => p.id === d.projectId) : undefined;
      const now = new Date().toISOString();
      const project: Project = {
        id: existing?.id ?? uid('prj'),
        name: d.projectName.trim(),
        customerId,
        roomType: 'Wardrobe',
        status: existing?.status ?? 'In Discussion',
        config: d.config,
        thumbnail: viewerApi.screenshot({ width: 480, type: 'image/jpeg', quality: 0.72 }) ?? existing?.thumbnail,
        discountPercent: d.discountPercent,
        notes: existing?.notes ?? '',
        createdAt: existing?.createdAt ?? now,
        updatedAt: now,
      };
      const res = await dispatch(saveProject({ project, isNew: !existing }));
      if (saveProject.rejected.match(res)) throw new Error(res.error.message ?? 'Save failed');
      if (customerIdOverride) dispatch(designerActions.setCustomer(customerIdOverride));
      dispatch(designerActions.markSaved(res.payload.id));
      return res.payload;
    },
    [d, projects, dispatch],
  );
}

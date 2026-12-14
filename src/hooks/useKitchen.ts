/** Live price and saving for the kitchen open in the kitchen designer. */
import { useCallback, useMemo } from 'react';
import { useAppDispatch, useAppSelector } from './store';
import { calculateKitchenPrice } from '../features/kitchen/pricing';
import { saveProject } from '../features/projects/projectsSlice';
import { kitchenActions } from '../features/kitchen/kitchenSlice';
import { configFromModel, WARDROBE_MODELS } from '../features/wardrobe/models';
import { KIND_INFO } from '../features/kitchen/models';
import { viewerApi } from '../three/controls/viewerApi';
import { uid } from '../utils/id';
import type { Project } from '../types';

export function useKitchenPrice() {
  const config = useAppSelector((s) => s.kitchen.config);
  const discount = useAppSelector((s) => s.kitchen.discountPercent);
  const rules = useAppSelector((s) => s.pricing.rules);
  const materials = useAppSelector((s) => s.materials.items);
  return useMemo(() => calculateKitchenPrice(config, rules, materials, discount), [config, rules, materials, discount]);
}

export function useSaveKitchen() {
  const dispatch = useAppDispatch();
  const k = useAppSelector((s) => s.kitchen);
  const projects = useAppSelector((s) => s.projects.items);

  return useCallback(
    async (customerIdOverride?: string): Promise<Project> => {
      const customerId = customerIdOverride ?? k.customerId;
      if (!customerId) throw new Error('Choose a customer first');
      if (!k.projectName.trim()) throw new Error('Give the project a name');
      const existing = k.projectId ? projects.find((p) => p.id === k.projectId) : undefined;
      const now = new Date().toISOString();
      const project: Project = {
        id: existing?.id ?? uid('prj'),
        name: k.projectName.trim(),
        customerId,
        roomType: (KIND_INFO[k.config.kind] ?? KIND_INFO.kitchen).roomType,
        status: existing?.status ?? 'In Discussion',
        // Kitchens keep their design in `kitchen`; `config` is a placeholder for older screens.
        config: existing?.config ?? configFromModel(WARDROBE_MODELS[0]),
        kitchen: k.config,
        thumbnail: viewerApi.screenshot({ width: 480, type: 'image/jpeg', quality: 0.72 }) ?? existing?.thumbnail,
        discountPercent: k.discountPercent,
        notes: existing?.notes ?? '',
        createdAt: existing?.createdAt ?? now,
        updatedAt: now,
      };
      const res = await dispatch(saveProject({ project, isNew: !existing }));
      if (saveProject.rejected.match(res)) throw new Error(res.error.message ?? 'Save failed');
      if (customerIdOverride) dispatch(kitchenActions.setCustomer(customerIdOverride));
      dispatch(kitchenActions.markSaved({ projectId: res.payload.id }));
      return res.payload;
    },
    [k, projects, dispatch],
  );
}

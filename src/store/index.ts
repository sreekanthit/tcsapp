/**
 * Redux store: combines every feature slice.
 */
import { configureStore } from '@reduxjs/toolkit';
import designer from '../features/wardrobe/designerSlice';
import materials from '../features/materials/materialsSlice';
import pricing from '../features/pricing/pricingSlice';
import customers from '../features/customers/customersSlice';
import projects from '../features/projects/projectsSlice';
import auth from '../features/app/authSlice';
import kitchen from '../features/kitchen/kitchenSlice';
import plans from '../features/plan/plansSlice';
import view from '../features/app/viewSlice';

export const store = configureStore({
  reducer: { designer, kitchen, materials, pricing, customers, projects, plans, auth, view },
  // Configs are plain JSON, so the default checks are fine; we only relax
  // the immutability check because undo stacks can get large.
  middleware: (getDefault) => getDefault({ immutableCheck: false, serializableCheck: { warnAfter: 200 } }),
});

export type RootState = ReturnType<typeof store.getState>;
export type AppDispatch = typeof store.dispatch;

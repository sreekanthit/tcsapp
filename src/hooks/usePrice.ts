/** Live price for the design currently open in the designer. */
import { useMemo } from 'react';
import { useAppSelector } from './store';
import { calculatePrice } from '../features/pricing/engine';

export function usePrice() {
  const config = useAppSelector((s) => s.designer.config);
  const discount = useAppSelector((s) => s.designer.discountPercent);
  const rules = useAppSelector((s) => s.pricing.rules);
  const materials = useAppSelector((s) => s.materials.items);
  return useMemo(() => calculatePrice(config, rules, materials, discount), [config, rules, materials, discount]);
}

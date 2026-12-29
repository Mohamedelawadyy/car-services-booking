'use client';

import { useSession } from '@/lib/session-context';
import type { CarModel, Service } from '@/lib/types';
import { useApi } from '@/lib/use-api';

/** Names for the ids inside a list's filters. */
export function useNames() {
  const { branches } = useSession();
  const models = useApi<CarModel[]>('/catalog/car-models');
  const services = useApi<Service[]>('/catalog/services');
  return {
    modelList: models.data ?? [],
    serviceList: services.data ?? [],
    models: new Map(models.data?.map((m) => [m.id, `${m.make} ${m.name}`])),
    services: new Map(services.data?.map((s) => [s.id, s.nameAr])),
    branches: new Map(branches.map((b) => [b.id, b.nameAr])),
  };
}

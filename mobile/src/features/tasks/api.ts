import { mockTasksApi, USE_MOCKS } from '@/dev';
import { api } from '@/lib/api';

import type { CreateTaskInput, Task } from './types';

// Endpoints: server/PROJECT_STRUCTURE.md → Endpoints.
const httpTasksApi = {
  list: async () => (await api.get<Task[]>('/tasks')).data,
  create: async (input: CreateTaskInput) => (await api.post<Task>('/tasks', input)).data,
  /** Every task id in the new checklist order; returns the tasks in that order. */
  reorder: async (ids: string[]) => (await api.put<Task[]>('/tasks/order', { ids })).data,
  /** Past days keep their copy of the task; only the checklist changes. */
  remove: async (id: string) => {
    await api.delete(`/tasks/${id}`);
  },
};

// TEMP: mock mode until the backend exists (see src/dev/README.md).
export const tasksApi = USE_MOCKS ? mockTasksApi : httpTasksApi;

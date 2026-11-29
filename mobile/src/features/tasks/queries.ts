import { queryOptions, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { tasksApi } from './api';
import type { Task } from './types';

export const taskKeys = {
  all: ['tasks'] as const,
  lists: () => [...taskKeys.all, 'list'] as const,
};

export const taskQueries = {
  list: () =>
    queryOptions({
      queryKey: taskKeys.lists(),
      queryFn: tasksApi.list,
      staleTime: 5 * 60_000,
    }),
};

/** The user's recurring tasks: the checklist for each day's submission. */
export function useTasks() {
  return useQuery(taskQueries.list());
}

/**
 * Adds a habit. The list cache is updated from the response, so the Habits and Today screens
 * show it right away without a refetch.
 */
export function useCreateTask() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: tasksApi.create,
    onSuccess: (task) =>
      queryClient.setQueryData<Task[]>(taskKeys.lists(), (tasks) => [...(tasks ?? []), task]),
  });
}

/**
 * Saves a new checklist order (every task id). Optimistic: the list shows the new order at once
 * and goes back to the old one if the server refuses.
 */
export function useReorderTasks() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: tasksApi.reorder,
    onMutate: async (ids) => {
      await queryClient.cancelQueries({ queryKey: taskKeys.lists() });
      const previous = queryClient.getQueryData<Task[]>(taskKeys.lists());
      if (previous) {
        const byId = new Map(previous.map((task) => [task.id, task]));
        queryClient.setQueryData<Task[]>(
          taskKeys.lists(),
          ids.flatMap((id) => byId.get(id) ?? [])
        );
      }
      return { previous };
    },
    onError: (error, _ids, context) => {
      if (context?.previous) queryClient.setQueryData(taskKeys.lists(), context.previous);
      // 400: our list was stale (changed on another device), so fetch the real one. Not on
      // network errors: a failing refetch would swap the list for an error screen.
      if (error.status === 400)
        return queryClient.invalidateQueries({ queryKey: taskKeys.lists() });
    },
    onSuccess: (tasks) => queryClient.setQueryData(taskKeys.lists(), tasks),
  });
}

/** Removes a habit from the checklist. Submitted days are unaffected (they keep a copy). */
export function useDeleteTask() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: tasksApi.remove,
    onSuccess: (_, id) =>
      queryClient.setQueryData<Task[]>(taskKeys.lists(), (tasks) =>
        tasks?.filter((task) => task.id !== id)
      ),
    // 404: already gone (e.g. deleted on another device): refetch to show the real list.
    onError: (error) => {
      if (error.status === 404)
        return queryClient.invalidateQueries({ queryKey: taskKeys.lists() });
    },
  });
}

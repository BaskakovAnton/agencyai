/**
 * Абстракция локального хранилища: память для тестов и IndexedDB для браузера.
 * Ядро не знает, куда пишет: ему нужны только read, write и clear.
 */
export interface StorageBackend {
  read(): Promise<string | null>;
  write(value: string): Promise<void>;
  clear(): Promise<void>;
}

export const STATE_KEY = "workspace-state";

/** Память: то же поведение, что у IndexedDB, но без браузера — так ядро остаётся проверяемым. */
export const createMemoryBackend = (initial: string | null = null): StorageBackend => {
  let value: string | null = initial;
  return {
    read: async () => value,
    write: async (next: string) => {
      value = next;
    },
    clear: async () => {
      value = null;
    },
  };
};

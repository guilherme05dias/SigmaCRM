// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { shouldReloadAfterPreloadError } from './preloadRecovery';

describe('recuperação de módulos após deploy', () => {
    it('recarrega uma vez e bloqueia ciclos de atualização', () => {
        const values = new Map<string, string>();
        const storage = {
            getItem: (key: string) => values.get(key) ?? null,
            setItem: (key: string, value: string) => values.set(key, value),
        };

        expect(shouldReloadAfterPreloadError(storage, 100_000)).toBe(true);
        expect(shouldReloadAfterPreloadError(storage, 100_500)).toBe(false);
        expect(shouldReloadAfterPreloadError(storage, 131_000)).toBe(true);
    });
});

// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppErrorBoundary } from './AppErrorBoundary';

function BrokenScreen(): never {
    throw new Error('chunk indisponível');
}

describe('AppErrorBoundary', () => {
    beforeEach(() => {
        vi.spyOn(console, 'error').mockImplementation(() => undefined);
    });

    afterEach(() => {
        vi.restoreAllMocks();
    });

    it('substitui uma falha de tela por uma recuperação compreensível', () => {
        render(
            <AppErrorBoundary>
                <BrokenScreen />
            </AppErrorBoundary>,
        );

        expect(screen.getByRole('alert')).toHaveTextContent('Não foi possível abrir esta tela');
        expect(screen.getByRole('button', { name: 'Atualizar página' })).toBeVisible();
        expect(screen.getByRole('button', { name: 'Voltar ao início' })).toBeVisible();
    });
});

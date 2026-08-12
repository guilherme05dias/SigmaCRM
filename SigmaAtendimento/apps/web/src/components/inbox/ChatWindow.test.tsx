// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ChatWindow } from './ChatWindow';

const conversation = {
    id: 'conversation-1',
    contactId: 'contact-1',
    contact: {
        phone: '5549999999999',
        name: 'Cliente teste',
        includeInServiceReports: true,
        businessId: null,
        customer: { id: 'customer-1', name: 'Empresa teste', businesses: [] },
    },
    status: 'ASSIGNED' as const,
    assignedUserId: 'user-1',
    assignedUser: { id: 'user-1', name: 'Atendente' },
    unreadCount: 0,
    messages: [],
};

function renderChatWindow(options: {
    conversation?: any;
    messages?: any[];
    serviceTopics?: Array<{ id: string; name: string; active?: boolean }>;
    transferUsers?: Array<{ id: string; name: string; active?: boolean }>;
    isLoadingServiceTopics?: boolean;
    serviceTopicsError?: string | null;
    onReloadServiceTopics?: () => Promise<void>;
    onTransfer?: (target: { departmentId?: string; assignedUserId?: string }) => void;
    onCloseConversation?: (payload: any) => Promise<void>;
} = {}) {
    const onReloadServiceTopics = options.onReloadServiceTopics ?? vi.fn().mockResolvedValue(undefined);
    render(
        <MemoryRouter>
            <ChatWindow
                currentUser={{ id: 'user-1', name: 'Atendente', role: 'ATTENDANT' } as any}
                conversation={options.conversation ?? conversation}
                messages={options.messages ?? []}
                isLoading={false}
                isSubmitting={false}
                isSyncingHistory={false}
                sendError={null}
                onTake={vi.fn()}
                onSend={vi.fn().mockResolvedValue(true)}
                onEdit={vi.fn().mockResolvedValue(true)}
                onReact={vi.fn().mockResolvedValue(true)}
                onSyncHistory={vi.fn().mockResolvedValue(undefined)}
                onTransfer={options.onTransfer ?? vi.fn()}
                onCloseConversation={options.onCloseConversation ?? vi.fn().mockResolvedValue(undefined)}
                onCreateTicket={vi.fn().mockResolvedValue(undefined)}
                isClosingConversation={false}
                isCreatingTicket={false}
                createTicketError={null}
                departments={[]}
                transferUsers={options.transferUsers ?? []}
                serviceTopics={options.serviceTopics ?? [{ id: '55555555-5555-4555-8555-555555555555', name: 'Sigma PDV', active: true }]}
                isLoadingServiceTopics={options.isLoadingServiceTopics ?? false}
                serviceTopicsError={options.serviceTopicsError ?? null}
                onReloadServiceTopics={onReloadServiceTopics}
                technicians={[]}
                hasMore={false}
                onLoadMore={vi.fn()}
                isRealtimeConnected
                isRefreshing={false}
                lastSyncedAt={null}
            />
        </MemoryRouter>,
    );
    return { onReloadServiceTopics };
}

describe('transferência do atendimento', () => {
    afterEach(() => cleanup());

    it('permite escolher um usuário ativo como destino específico', () => {
        const onTransfer = vi.fn();
        renderChatWindow({
            onTransfer,
            transferUsers: [
                { id: 'user-2', name: 'Beatriz', active: true },
                { id: 'user-3', name: 'Usuário inativo', active: false },
            ],
        });

        const destination = screen.getByRole('combobox', { name: 'Destino da transferência' });
        expect(within(destination).getByRole('option', { name: 'Beatriz' })).toBeTruthy();
        expect(within(destination).queryByRole('option', { name: 'Usuário inativo' })).toBeNull();

        fireEvent.change(destination, { target: { value: 'user:user-2' } });
        fireEvent.click(screen.getByRole('button', { name: 'Transferir' }));

        expect(onTransfer).toHaveBeenCalledWith({ assignedUserId: 'user-2' });
    });
});

describe('encerramento do atendimento no WhatsApp', () => {
    beforeEach(() => {
        Object.defineProperty(Element.prototype, 'scrollIntoView', { configurable: true, value: vi.fn() });
    });

    afterEach(() => cleanup());

    it('preserva as opções atuais e oferece avaliação como alternativa', async () => {
        renderChatWindow();
        fireEvent.click(screen.getByRole('button', { name: 'Encerrar atendimento' }));

        expect(screen.getByRole('radio', { name: /Encerrar com avaliação/ })).toBeTruthy();
        expect(screen.getByRole('radio', { name: /Encerrar e enviar promoção/ })).toBeTruthy();
        expect(screen.getByRole('radio', { name: /Encerrar por inatividade\/sem resposta/ })).toBeTruthy();
        expect(screen.getByRole('radio', { name: /Encerrar sem mandar mensagem/ })).toBeTruthy();
        expect(screen.getByText(/solicita uma nota de 1 a 10/i)).toBeTruthy();
        expect((screen.getByRole('button', { name: 'Escolha como encerrar' }) as HTMLButtonElement).disabled).toBe(true);

        fireEvent.click(screen.getByRole('radio', { name: /Encerrar sem mandar mensagem/ }));
        expect((screen.getByRole('button', { name: 'Fechar sem mensagem' }) as HTMLButtonElement).disabled).toBe(false);
    });

    it('envia o modo de avaliação ao finalizar', async () => {
        const onCloseConversation = vi.fn().mockResolvedValue(undefined);
        renderChatWindow({ onCloseConversation });
        fireEvent.click(screen.getByRole('button', { name: 'Encerrar atendimento' }));
        fireEvent.click(screen.getByRole('radio', { name: /Encerrar com avaliação/ }));
        fireEvent.change(screen.getByLabelText('Resultado'), { target: { value: 'RESOLVIDO' } });
        fireEvent.change(screen.getByLabelText('Sistema / assunto'), { target: { value: '55555555-5555-4555-8555-555555555555' } });
        fireEvent.change(screen.getByLabelText('Resumo do atendimento'), { target: { value: 'Solicitação concluída.' } });
        fireEvent.click(screen.getByRole('button', { name: 'Encerrar com avaliação' }));

        await Promise.resolve();
        expect(onCloseConversation).toHaveBeenCalledWith(expect.objectContaining({ closureMode: 'WITH_RATING' }));
    });

    it('desabilita a avaliação para contato excluído dos relatórios', () => {
        renderChatWindow({
            conversation: {
                ...conversation,
                contact: { ...conversation.contact, includeInServiceReports: false },
            },
        });
        fireEvent.click(screen.getByRole('button', { name: 'Encerrar atendimento' }));

        const ratingOption = screen.getByRole('radio', { name: /Encerrar com avaliação/ }) as HTMLInputElement;
        expect(ratingOption.disabled).toBe(true);
        expect(screen.getByText('A avaliação está desativada no cadastro deste contato.')).toBeTruthy();
    });

    it('@spec:AC-018 envia o modo de promoção no encerramento normal', async () => {
        const onCloseConversation = vi.fn().mockResolvedValue(undefined);
        renderChatWindow({ onCloseConversation });
        fireEvent.click(screen.getByRole('button', { name: 'Encerrar atendimento' }));
        fireEvent.click(screen.getByRole('radio', { name: /Encerrar e enviar promoção/ }));
        fireEvent.change(screen.getByLabelText('Resultado'), { target: { value: 'RESOLVIDO' } });
        fireEvent.change(screen.getByLabelText('Sistema / assunto'), { target: { value: '55555555-5555-4555-8555-555555555555' } });
        fireEvent.change(screen.getByLabelText('Resumo do atendimento'), { target: { value: 'Solicitação concluída.' } });
        fireEvent.click(screen.getByRole('button', { name: 'Encerrar e enviar promoção' }));

        await Promise.resolve();
        expect(onCloseConversation).toHaveBeenCalledWith(expect.objectContaining({ closureMode: 'WITH_PROMOTION' }));
    });

    it('atualiza os sistemas ao abrir o encerramento', () => {
        const onReloadServiceTopics = vi.fn().mockResolvedValue(undefined);
        renderChatWindow({ onReloadServiceTopics });

        fireEvent.click(screen.getByRole('button', { name: 'Encerrar atendimento' }));

        expect(onReloadServiceTopics).toHaveBeenCalledTimes(1);
        expect(screen.getByRole('option', { name: 'Sigma PDV' })).toBeTruthy();
    });

    it('explica a falha de carregamento e permite tentar novamente', () => {
        const onReloadServiceTopics = vi.fn().mockResolvedValue(undefined);
        renderChatWindow({
            serviceTopics: [],
            serviceTopicsError: 'Falha de rede',
            onReloadServiceTopics,
        });

        fireEvent.click(screen.getByRole('button', { name: 'Encerrar atendimento' }));
        fireEvent.click(screen.getByRole('button', { name: 'Tentar novamente' }));

        expect(screen.getByRole('alert').textContent).toContain('Não foi possível carregar');
        expect(onReloadServiceTopics).toHaveBeenCalledTimes(2);
    });
});

describe('mídias no atendimento', () => {
    beforeEach(() => {
        Object.defineProperty(Element.prototype, 'scrollIntoView', { configurable: true, value: vi.fn() });
    });

    afterEach(() => cleanup());

    it('mantém o reprodutor de áudio recebido amplo e responsivo', () => {
        renderChatWindow({
            messages: [{
                id: 'audio-1',
                conversationId: 'conversation-1',
                direction: 'INBOUND',
                type: 'AUDIO',
                body: null,
                mediaUrl: 'https://example.test/audio.ogg',
                waMessageId: 'wa-audio-1',
                createdAt: new Date().toISOString(),
            }],
        });

        const audio = screen.getByLabelText('Áudio recebido');
        expect(audio.className).toContain('h-12');
        expect(audio.className).toContain('w-full');
        expect(audio.parentElement?.className).toContain('w-full');
        expect(audio.parentElement?.parentElement?.parentElement?.className).toContain('w-full');
        expect(audio.parentElement?.parentElement?.parentElement?.className).toContain('max-w-[22rem]');
    });
});

import { ConversationCloseMode } from '@prisma/client';
import { describe, expect, it } from 'vitest';
import { getConversationClosureBehavior } from './conversationClosure.service';

describe('modos de encerramento do atendimento', () => {
    it('@spec:AC-018 envia a despedida normal sem pedido de avaliação', () => {
        const result = getConversationClosureBehavior({
            closeMode: ConversationCloseMode.WITH_PROMOTION,
            includeInServiceReports: true,
            closingMessage: 'Obrigado pelo contato.',
        });

        expect(result.shouldSendClosingMessage).toBe(true);
        expect(result.shouldRequestSatisfaction).toBe(false);
        expect(result.closingText).toBe('Obrigado pelo contato.');
    });

    it('@spec:AC-019 mantém despedida no encerramento por inatividade', () => {
        const result = getConversationClosureBehavior({
            closeMode: ConversationCloseMode.INACTIVITY,
            includeInServiceReports: true,
            inactivityClosingMessage: 'Encerramos por falta de resposta.',
        });

        expect(result.shouldRequestSatisfaction).toBe(false);
        expect(result.closingText).toBe('Encerramos por falta de resposta.');
    });

    it('solicita uma nota de 1 a 10 no modo com avaliação', () => {
        const result = getConversationClosureBehavior({
            closeMode: ConversationCloseMode.WITH_RATING,
            includeInServiceReports: true,
            closingMessage: 'Obrigado pelo contato.',
        });

        expect(result.shouldRequestSatisfaction).toBe(true);
        expect(result.closingText).toContain('Obrigado pelo contato.');
        expect(result.closingText).toMatch(/1 a 10.*nota/i);
    });

    it('não solicita avaliação para contato excluído dos relatórios', () => {
        const result = getConversationClosureBehavior({
            closeMode: ConversationCloseMode.WITH_RATING,
            includeInServiceReports: false,
            closingMessage: 'Obrigado pelo contato.',
        });

        expect(result.shouldRequestSatisfaction).toBe(false);
        expect(result.closingText).not.toMatch(/1 a 10|qual nota/i);
    });

    it('não gera nenhuma mensagem no encerramento silencioso', () => {
        const result = getConversationClosureBehavior({
            closeMode: ConversationCloseMode.SILENT,
            includeInServiceReports: true,
        });

        expect(result.shouldSendClosingMessage).toBe(false);
        expect(result.closingText).toBe('');
    });
});

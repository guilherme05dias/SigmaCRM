import { ConversationCloseMode } from '@prisma/client';

export const DEFAULT_CLOSING_WITH_RATING_MESSAGE = 'Atendimento encerrado. Se precisar de algo, envie uma nova mensagem.';
export const DEFAULT_INACTIVITY_CLOSING_MESSAGE = 'Encerramos este atendimento por falta de resposta. Quando precisar, envie uma nova mensagem e retomaremos o atendimento.';

export function getConversationClosureBehavior(input: {
    closeMode: ConversationCloseMode;
    includeInServiceReports: boolean;
    closingMessage?: string | null;
    inactivityClosingMessage?: string | null;
}) {
    const shouldSendClosingMessage = input.closeMode !== ConversationCloseMode.SILENT;
    // WITH_RATING é preservado para consulta histórica, porém novos
    // encerramentos nunca iniciam uma pesquisa de satisfação.
    const shouldRequestSatisfaction = false;
    const closingText = shouldSendClosingMessage
        ? (input.closeMode === ConversationCloseMode.INACTIVITY
            ? input.inactivityClosingMessage?.trim() || DEFAULT_INACTIVITY_CLOSING_MESSAGE
            : input.closingMessage?.trim() || DEFAULT_CLOSING_WITH_RATING_MESSAGE)
        : '';

    return { shouldSendClosingMessage, shouldRequestSatisfaction, closingText };
}

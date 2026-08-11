import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
    findUnique: vi.fn(),
    sendMediaWithOutbox: vi.fn(),
}));
vi.mock('../lib/prisma', () => ({ prisma: { settings: { findUnique: mocks.findUnique } } }));
vi.mock('./whatsappOutbox.service', () => ({ sendMediaWithOutbox: mocks.sendMediaWithOutbox }));

import { sendWeeklyPromotion } from './weeklyPromotion.service';

describe('envio da promoção semanal', () => {
    beforeEach(() => vi.clearAllMocks());

    it('@spec:AC-018 envia imagem e descrição pela outbox quando a promoção está ativa e completa', async () => {
        mocks.findUnique.mockResolvedValue({
            weeklyPromotionEnabled: true,
            weeklyPromotionDescription: 'Oferta da semana',
            weeklyPromotionImageUrl: 'https://cdn.example/promo.png',
            weeklyPromotionStoragePath: 'company/promo.png',
            weeklyPromotionFileName: 'promocao-da-semana.png',
            weeklyPromotionMimeType: 'image/png',
        });
        mocks.sendMediaWithOutbox.mockResolvedValue({ outboxId: 'outbox-1', waMessageId: 'wa-1' });

        await expect(sendWeeklyPromotion({ companyId: 'company', conversationId: 'conversation', toPhone: '5549999999999' }))
            .resolves.toMatchObject({ sent: true, outboxId: 'outbox-1' });
        expect(mocks.sendMediaWithOutbox).toHaveBeenCalledWith(expect.objectContaining({
            type: 'IMAGE', caption: 'Oferta da semana', fileName: 'promocao-da-semana.png',
        }));
    });

    it('@spec:AC-019 não envia mídia quando a promoção está incompleta ou desativada', async () => {
        mocks.findUnique.mockResolvedValue({
            weeklyPromotionEnabled: false,
            weeklyPromotionDescription: 'Oferta da semana',
            weeklyPromotionImageUrl: 'https://cdn.example/promo.png',
            weeklyPromotionStoragePath: 'company/promo.png',
            weeklyPromotionFileName: 'promocao-da-semana.png',
            weeklyPromotionMimeType: 'image/png',
        });

        await expect(sendWeeklyPromotion({ companyId: 'company', conversationId: 'conversation', toPhone: '5549999999999' }))
            .resolves.toEqual({ sent: false });
        expect(mocks.sendMediaWithOutbox).not.toHaveBeenCalled();
    });
});

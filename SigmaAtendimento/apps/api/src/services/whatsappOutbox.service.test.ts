import { describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
    create: vi.fn(),
    update: vi.fn(),
    provider: { sendMedia: vi.fn(), sendText: vi.fn() },
}));
vi.mock('../lib/prisma', () => ({
    prisma: { whatsAppOutbox: { create: mocks.create, update: mocks.update } },
}));
vi.mock('../whatsapp', () => ({ getWhatsAppProvider: () => mocks.provider }));

import { sendMediaWithOutbox } from './whatsappOutbox.service';

describe('outbox do WhatsApp', () => {
    it('@spec:AC-020 registra falha de mídia no outbox para não perder o envio posterior', async () => {
        mocks.create.mockResolvedValue({ id: 'outbox-1' });
        mocks.provider.sendMedia.mockRejectedValue(new Error('imagem indisponível'));

        await expect(sendMediaWithOutbox({
            companyId: 'company-1',
            conversationId: 'conversation-1',
            toPhone: '5549999999999',
            type: 'IMAGE',
            mediaUrl: 'https://cdn.example/promo.png',
            fileName: 'promocao-da-semana.png',
            caption: 'Oferta',
        })).rejects.toThrow('imagem indisponível');

        expect(mocks.create).toHaveBeenCalledWith(expect.objectContaining({
            data: expect.objectContaining({ status: 'PENDING', payload: expect.objectContaining({ mediaUrl: 'https://cdn.example/promo.png' }) }),
        }));
        expect(mocks.update).toHaveBeenCalledWith(expect.objectContaining({
            where: { id: 'outbox-1' },
            data: expect.objectContaining({ status: 'FAILED', attempts: { increment: 1 } }),
        }));
    });
});

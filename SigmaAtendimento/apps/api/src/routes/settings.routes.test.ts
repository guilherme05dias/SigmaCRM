import express from 'express';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
    role: 'ADMIN',
    findUnique: vi.fn(),
    upsert: vi.fn(),
    companyFindUnique: vi.fn(),
    companyUpdate: vi.fn(),
    upload: vi.fn(),
    remove: vi.fn(),
}));

vi.mock('../lib/prisma', () => ({
    prisma: {
        settings: { findUnique: mocks.findUnique, upsert: mocks.upsert },
        company: { findUnique: mocks.companyFindUnique, update: mocks.companyUpdate },
        user: { findFirst: vi.fn() },
        department: { findFirst: vi.fn() },
    },
}));
vi.mock('../middlewares/auth.middleware', () => ({
    authMiddleware: (req: any, _res: any, next: any) => {
        req.user = { id: 'user-1', companyId: 'company-1', role: mocks.role };
        next();
    },
}));
vi.mock('../lib/tenant', () => ({ getCompanyId: () => 'company-1' }));
vi.mock('../services/promotionStorage.service', () => ({
    PromotionUploadValidationError: class PromotionUploadValidationError extends Error {
        constructor(message: string, readonly statusCode = 400) { super(message); }
    },
    extensionForWeeklyPromotionMimeType: () => 'png',
    weeklyPromotionImageConstraints: { maxBytes: 5 * 1024 * 1024 },
    uploadWeeklyPromotionImage: mocks.upload,
    deleteWeeklyPromotionImage: mocks.remove,
}));

import settingsRouter from './settings.routes';

const app = express();
app.use(express.json());
app.use('/api/settings', settingsRouter);

describe('configurações da promoção semanal', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mocks.role = 'ADMIN';
        mocks.findUnique.mockResolvedValue(null);
        mocks.upload.mockResolvedValue({
            storagePath: 'company-1/file.png',
            publicUrl: 'https://cdn.example/file.png',
        });
        mocks.upsert.mockImplementation(async ({ create, update }: any) => ({ id: 'settings-1', ...(create || update) }));
        mocks.companyFindUnique.mockResolvedValue(null);
    });

    it('@spec:AC-014 salva imagem, descrição e ativa a promoção', async () => {
        const response = await request(app)
            .post('/api/settings/weekly-promotion')
            .field('description', 'Oferta da semana')
            .attach('image', Buffer.from('imagem'), { filename: 'promo.png', contentType: 'image/png' });

        expect(response.status).toBe(201);
        expect(mocks.upload).toHaveBeenCalledWith(expect.objectContaining({ companyId: 'company-1' }));
        expect(mocks.upsert).toHaveBeenCalledWith(expect.objectContaining({
            update: expect.objectContaining({ weeklyPromotionEnabled: true, weeklyPromotionDescription: 'Oferta da semana' }),
        }));
    });

    it('@spec:AC-015 preserva a configuração quando falta descrição', async () => {
        const response = await request(app)
            .post('/api/settings/weekly-promotion')
            .attach('image', Buffer.from('imagem'), { filename: 'promo.png', contentType: 'image/png' });

        expect(response.status).toBe(400);
        expect(mocks.upload).not.toHaveBeenCalled();
        expect(mocks.upsert).not.toHaveBeenCalled();
    });

    it('@spec:AC-015 rejeita descrição multipart acima de 1000 caracteres sem enviar arquivo', async () => {
        const response = await request(app)
            .post('/api/settings/weekly-promotion')
            .field('description', 'x'.repeat(1001))
            .attach('image', Buffer.from('imagem'), { filename: 'promo.png', contentType: 'image/png' });

        expect(response.status).toBe(400);
        expect(mocks.upload).not.toHaveBeenCalled();
    });

    it('@spec:AC-016 recusa alteração para perfil sem permissão', async () => {
        mocks.role = 'ATTENDANT';
        const response = await request(app)
            .put('/api/settings')
            .send({ weeklyPromotionEnabled: false });

        expect(response.status).toBe(403);
        expect(mocks.upsert).not.toHaveBeenCalled();
    });

    it('@spec:AC-017 permite desativar sem apagar os metadados da promoção', async () => {
        const response = await request(app)
            .put('/api/settings')
            .send({ weeklyPromotionEnabled: false });

        expect(response.status).toBe(200);
        expect(mocks.upsert).toHaveBeenCalledWith(expect.objectContaining({
            update: expect.objectContaining({ weeklyPromotionEnabled: false }),
        }));
        expect(mocks.remove).not.toHaveBeenCalled();
    });

    it('@spec:AC-017 ignora descrição vazia ao salvar outras configurações com a promoção desativada', async () => {
        const response = await request(app)
            .put('/api/settings')
            .send({ closingMessage: 'Nova despedida.', weeklyPromotionEnabled: false, weeklyPromotionDescription: '' });

        expect(response.status).toBe(200);
        expect(mocks.upsert).toHaveBeenCalledWith(expect.objectContaining({
            update: expect.objectContaining({ closingMessage: 'Nova despedida.', weeklyPromotionEnabled: false }),
        }));
        expect(mocks.upsert.mock.calls.at(-1)?.[0]?.update).not.toHaveProperty('weeklyPromotionDescription');
    });

    it('atualiza somente a descrição e valida completude com a imagem já salva', async () => {
        mocks.findUnique.mockResolvedValue({
            weeklyPromotionDescription: 'Texto anterior',
            weeklyPromotionImageUrl: 'https://cdn.example/file.png',
            weeklyPromotionStoragePath: 'company-1/file.png',
            weeklyPromotionFileName: 'promocao-da-semana.png',
            weeklyPromotionMimeType: 'image/png',
        });
        const response = await request(app)
            .put('/api/settings')
            .send({ weeklyPromotionEnabled: true, weeklyPromotionDescription: 'Novo texto' });

        expect(response.status).toBe(200);
        expect(mocks.upsert).toHaveBeenCalledWith(expect.objectContaining({
            update: expect.objectContaining({ weeklyPromotionEnabled: true, weeklyPromotionDescription: 'Novo texto' }),
        }));
    });

    it('@spec:AC-015 recusa corpo multipart acima do limite antes de processar o arquivo', async () => {
        const response = await request(app)
            .post('/api/settings/weekly-promotion')
            .set('Content-Type', 'multipart/form-data; boundary=teste')
            .set('Content-Length', String((5 * 1024 * 1024) + (256 * 1024)))
            .send('');

        expect(response.status).toBe(413);
        expect(mocks.upload).not.toHaveBeenCalled();
    });
});

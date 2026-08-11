import { afterEach, describe, expect, it, vi } from 'vitest';
import {
    PromotionUploadValidationError,
    uploadWeeklyPromotionImage,
    validateWeeklyPromotionImage,
} from './promotionStorage.service';

describe('armazenamento da promoção semanal', () => {
    const originalUrl = process.env.SUPABASE_URL;
    const originalKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

    afterEach(() => {
        process.env.SUPABASE_URL = originalUrl;
        process.env.SUPABASE_SERVICE_ROLE_KEY = originalKey;
        vi.unstubAllGlobals();
    });

    it('@spec:AC-014 envia uma imagem válida para caminho versionado e retorna URL pública', async () => {
        process.env.SUPABASE_URL = 'https://project.supabase.co';
        process.env.SUPABASE_SERVICE_ROLE_KEY = 'service-role';
        const fetchMock = vi.fn().mockResolvedValue(new Response('{}', { status: 200 }));
        vi.stubGlobal('fetch', fetchMock);

        const stored = await uploadWeeklyPromotionImage({
            companyId: 'company-1',
            image: { mimeType: 'image/png', bytes: Buffer.from('png') },
        });

        expect(stored.storagePath).toMatch(/^company-1\/[\w-]+\.png$/);
        expect(stored.publicUrl).toBe(`https://project.supabase.co/storage/v1/object/public/weekly-promotions/${stored.storagePath}`);
        expect(fetchMock).toHaveBeenCalledWith(
            expect.stringContaining(`/storage/v1/object/weekly-promotions/${stored.storagePath}`),
            expect.objectContaining({ method: 'POST' }),
        );
    });

    it('@spec:AC-015 rejeita MIME, tamanho e arquivo vazio antes de alterar a configuração', () => {
        expect(() => validateWeeklyPromotionImage({ mimeType: 'application/pdf', bytes: Buffer.from('x') }))
            .toThrow(PromotionUploadValidationError);
        expect(() => validateWeeklyPromotionImage({ mimeType: 'image/jpeg', bytes: Buffer.alloc(0) }))
            .toThrow(PromotionUploadValidationError);
        expect(() => validateWeeklyPromotionImage({ mimeType: 'image/webp', bytes: Buffer.alloc(5 * 1024 * 1024 + 1) }))
            .toThrow(PromotionUploadValidationError);
    });
});

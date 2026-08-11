import { afterEach, describe, expect, it, vi } from 'vitest';
import {
    deleteWeeklyPromotionImage,
    PromotionUploadValidationError,
    uploadWeeklyPromotionImage,
    validateWeeklyPromotionImage,
} from './promotionStorage.service';

describe('armazenamento da promoção semanal', () => {
    const originalUrl = process.env.SUPABASE_URL;
    const originalKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    const originalCloudName = process.env.CLOUDINARY_CLOUD_NAME;
    const originalCloudinaryKey = process.env.CLOUDINARY_API_KEY;
    const originalCloudinarySecret = process.env.CLOUDINARY_API_SECRET;

    const restoreEnvironment = (name: string, value: string | undefined) => {
        if (value === undefined) delete process.env[name];
        else process.env[name] = value;
    };

    afterEach(() => {
        restoreEnvironment('SUPABASE_URL', originalUrl);
        restoreEnvironment('SUPABASE_SERVICE_ROLE_KEY', originalKey);
        restoreEnvironment('CLOUDINARY_CLOUD_NAME', originalCloudName);
        restoreEnvironment('CLOUDINARY_API_KEY', originalCloudinaryKey);
        restoreEnvironment('CLOUDINARY_API_SECRET', originalCloudinarySecret);
        vi.unstubAllGlobals();
    });

    it('@spec:AC-014 envia uma imagem válida ao Cloudinary e retorna URL pública', async () => {
        process.env.CLOUDINARY_CLOUD_NAME = 'sigma-cloud';
        process.env.CLOUDINARY_API_KEY = 'api-key';
        process.env.CLOUDINARY_API_SECRET = 'api-secret';
        const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({
            public_id: 'weekly-promotions/company-1/asset-1',
            secure_url: 'https://res.cloudinary.com/sigma-cloud/image/upload/asset-1.png',
        }), { status: 200, headers: { 'content-type': 'application/json' } }));
        vi.stubGlobal('fetch', fetchMock);

        const stored = await uploadWeeklyPromotionImage({
            companyId: 'company-1',
            image: { mimeType: 'image/png', bytes: Buffer.from('png') },
        });

        expect(stored.storagePath).toBe('cloudinary:weekly-promotions/company-1/asset-1');
        expect(stored.publicUrl).toBe('https://res.cloudinary.com/sigma-cloud/image/upload/asset-1.png');
        expect(fetchMock).toHaveBeenCalledWith('https://api.cloudinary.com/v1_1/sigma-cloud/image/upload', expect.objectContaining({ method: 'POST' }));
        const uploadBody = fetchMock.mock.calls[0]?.[1]?.body as FormData;
        expect(uploadBody.get('api_key')).toBe('api-key');
        expect(uploadBody.get('public_id')).toMatch(/^weekly-promotions\/company-1\/[\w-]+$/);
        expect(uploadBody.get('signature')).toMatch(/^[a-f0-9]{40}$/);
    });

    it('@spec:AC-014 remove do Cloudinary a imagem substituída', async () => {
        process.env.CLOUDINARY_CLOUD_NAME = 'sigma-cloud';
        process.env.CLOUDINARY_API_KEY = 'api-key';
        process.env.CLOUDINARY_API_SECRET = 'api-secret';
        const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ result: 'ok' }), { status: 200 }));
        vi.stubGlobal('fetch', fetchMock);

        await deleteWeeklyPromotionImage('cloudinary:weekly-promotions/company-1/asset-1');

        expect(fetchMock).toHaveBeenCalledWith('https://api.cloudinary.com/v1_1/sigma-cloud/image/destroy', expect.objectContaining({ method: 'POST' }));
        const destroyBody = fetchMock.mock.calls[0]?.[1]?.body as FormData;
        expect(destroyBody.get('public_id')).toBe('weekly-promotions/company-1/asset-1');
        expect(destroyBody.get('invalidate')).toBe('true');
    });

    it('mantém o Supabase como fallback quando Cloudinary não está configurado', async () => {
        delete process.env.CLOUDINARY_CLOUD_NAME;
        delete process.env.CLOUDINARY_API_KEY;
        delete process.env.CLOUDINARY_API_SECRET;
        process.env.SUPABASE_URL = 'https://project.supabase.co';
        process.env.SUPABASE_SERVICE_ROLE_KEY = 'service-role';
        const fetchMock = vi.fn().mockResolvedValue(new Response('{}', { status: 200 }));
        vi.stubGlobal('fetch', fetchMock);

        const stored = await uploadWeeklyPromotionImage({
            companyId: 'company-1',
            image: { mimeType: 'image/png', bytes: Buffer.from('png') },
        });

        expect(stored.storagePath).toMatch(/^company-1\/[\w-]+\.png$/);
        expect(stored.publicUrl).toContain('/storage/v1/object/public/weekly-promotions/');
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

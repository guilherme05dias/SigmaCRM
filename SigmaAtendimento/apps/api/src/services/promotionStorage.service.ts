import { randomUUID } from 'node:crypto';

const PROMOTION_BUCKET = 'weekly-promotions';
const MAX_PROMOTION_IMAGE_BYTES = 5 * 1024 * 1024;
const extensionByMimeType: Record<string, string> = {
    'image/jpeg': 'jpg',
    'image/png': 'png',
    'image/webp': 'webp',
};

export function extensionForWeeklyPromotionMimeType(mimeType: string) {
    return extensionByMimeType[mimeType];
}

export const weeklyPromotionImageConstraints = {
    allowedMimeTypes: Object.keys(extensionByMimeType),
    maxBytes: MAX_PROMOTION_IMAGE_BYTES,
};

export type PromotionImageUpload = {
    mimeType: string;
    bytes: Buffer;
};

export type StoredPromotionImage = {
    storagePath: string;
    publicUrl: string;
};

function storageConfiguration() {
    const url = process.env.SUPABASE_URL?.replace(/\/$/, '');
    const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!url || !serviceRoleKey) {
        throw new Error('Storage de promoções não está configurado no servidor.');
    }
    return { url, serviceRoleKey };
}

export function validateWeeklyPromotionImage(image: PromotionImageUpload) {
    if (!weeklyPromotionImageConstraints.allowedMimeTypes.includes(image.mimeType)) {
        throw new PromotionUploadValidationError('Envie uma imagem JPEG, PNG ou WebP.');
    }
    if (image.bytes.length === 0) {
        throw new PromotionUploadValidationError('A imagem da promoção não pode estar vazia.');
    }
    if (image.bytes.length > MAX_PROMOTION_IMAGE_BYTES) {
        throw new PromotionUploadValidationError('A imagem da promoção deve ter no máximo 5 MB.', 413);
    }
}

export class PromotionUploadValidationError extends Error {
    constructor(message: string, readonly statusCode = 400) {
        super(message);
        this.name = 'PromotionUploadValidationError';
    }
}

export async function uploadWeeklyPromotionImage(params: {
    companyId: string;
    image: PromotionImageUpload;
}): Promise<StoredPromotionImage> {
    validateWeeklyPromotionImage(params.image);
    const { url, serviceRoleKey } = storageConfiguration();
    const extension = extensionForWeeklyPromotionMimeType(params.image.mimeType);
    const storagePath = `${params.companyId}/${randomUUID()}.${extension}`;
    const response = await fetch(`${url}/storage/v1/object/${PROMOTION_BUCKET}/${storagePath}`, {
        method: 'POST',
        headers: {
            authorization: `Bearer ${serviceRoleKey}`,
            apikey: serviceRoleKey,
            'content-type': params.image.mimeType,
            'x-upsert': 'false',
        },
        body: Uint8Array.from(params.image.bytes),
    });
    if (!response.ok) {
        throw new Error(`Não foi possível enviar a imagem da promoção (${response.status}).`);
    }
    return {
        storagePath,
        publicUrl: `${url}/storage/v1/object/public/${PROMOTION_BUCKET}/${storagePath}`,
    };
}

export async function deleteWeeklyPromotionImage(storagePath?: string | null) {
    if (!storagePath) return;
    const { url, serviceRoleKey } = storageConfiguration();
    const response = await fetch(`${url}/storage/v1/object/${PROMOTION_BUCKET}`, {
        method: 'DELETE',
        headers: {
            authorization: `Bearer ${serviceRoleKey}`,
            apikey: serviceRoleKey,
            'content-type': 'application/json',
        },
        body: JSON.stringify({ prefixes: [storagePath] }),
    });
    if (!response.ok && response.status !== 404) {
        throw new Error(`Não foi possível remover a imagem promocional anterior (${response.status}).`);
    }
}

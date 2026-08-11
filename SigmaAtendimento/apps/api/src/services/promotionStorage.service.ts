import { createHash, randomUUID } from 'node:crypto';

const PROMOTION_BUCKET = 'weekly-promotions';
const CLOUDINARY_STORAGE_PREFIX = 'cloudinary:';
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

type SupabaseStorageConfiguration = {
    provider: 'supabase';
    url: string;
    serviceRoleKey: string;
};

type CloudinaryStorageConfiguration = {
    provider: 'cloudinary';
    cloudName: string;
    apiKey: string;
    apiSecret: string;
};

type PromotionStorageConfiguration = SupabaseStorageConfiguration | CloudinaryStorageConfiguration;

function storageConfiguration(): PromotionStorageConfiguration {
    const cloudName = process.env.CLOUDINARY_CLOUD_NAME?.trim();
    const apiKey = process.env.CLOUDINARY_API_KEY?.trim();
    const apiSecret = process.env.CLOUDINARY_API_SECRET?.trim();
    const hasAnyCloudinaryValue = Boolean(cloudName || apiKey || apiSecret);

    if (hasAnyCloudinaryValue) {
        if (!cloudName || !apiKey || !apiSecret) {
            throw new Error('Storage de promoções do Cloudinary está incompleto no servidor.');
        }
        return { provider: 'cloudinary', cloudName, apiKey, apiSecret };
    }

    const url = process.env.SUPABASE_URL?.replace(/\/$/, '');
    const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!url || !serviceRoleKey) {
        throw new Error('Storage de promoções não está configurado no servidor.');
    }
    return { provider: 'supabase', url, serviceRoleKey };
}

function cloudinarySignature(params: Record<string, string>, apiSecret: string) {
    const serialized = Object.entries(params)
        .filter(([, value]) => value !== '')
        .sort(([left], [right]) => left.localeCompare(right))
        .map(([key, value]) => `${key}=${value}`)
        .join('&');

    return createHash('sha1').update(`${serialized}${apiSecret}`).digest('hex');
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
    const configuration = storageConfiguration();
    const extension = extensionForWeeklyPromotionMimeType(params.image.mimeType);

    if (configuration.provider === 'cloudinary') {
        const timestamp = String(Math.floor(Date.now() / 1000));
        const publicId = `${PROMOTION_BUCKET}/${params.companyId}/${randomUUID()}`;
        const signature = cloudinarySignature({ public_id: publicId, timestamp }, configuration.apiSecret);
        const formData = new FormData();
        formData.append('file', new Blob([Uint8Array.from(params.image.bytes)], { type: params.image.mimeType }), `promocao.${extension}`);
        formData.append('api_key', configuration.apiKey);
        formData.append('timestamp', timestamp);
        formData.append('public_id', publicId);
        formData.append('signature', signature);

        const response = await fetch(`https://api.cloudinary.com/v1_1/${encodeURIComponent(configuration.cloudName)}/image/upload`, {
            method: 'POST',
            body: formData,
        });
        const payload = await response.json().catch(() => null) as { public_id?: string; secure_url?: string; error?: { message?: string } } | null;
        if (!response.ok || !payload?.public_id || !payload.secure_url) {
            const detail = payload?.error?.message ? `: ${payload.error.message}` : '';
            throw new Error(`Não foi possível enviar a imagem da promoção ao Cloudinary${detail}`);
        }

        return {
            storagePath: `${CLOUDINARY_STORAGE_PREFIX}${payload.public_id}`,
            publicUrl: payload.secure_url,
        };
    }

    const { url, serviceRoleKey } = configuration;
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
    const configuration = storageConfiguration();

    if (storagePath.startsWith(CLOUDINARY_STORAGE_PREFIX)) {
        if (configuration.provider !== 'cloudinary') {
            throw new Error('Cloudinary não está configurado para remover a imagem promocional anterior.');
        }
        const publicId = storagePath.slice(CLOUDINARY_STORAGE_PREFIX.length);
        const timestamp = String(Math.floor(Date.now() / 1000));
        const signedParams = { invalidate: 'true', public_id: publicId, timestamp };
        const formData = new FormData();
        formData.append('api_key', configuration.apiKey);
        formData.append('timestamp', timestamp);
        formData.append('public_id', publicId);
        formData.append('invalidate', 'true');
        formData.append('signature', cloudinarySignature(signedParams, configuration.apiSecret));

        const response = await fetch(`https://api.cloudinary.com/v1_1/${encodeURIComponent(configuration.cloudName)}/image/destroy`, {
            method: 'POST',
            body: formData,
        });
        if (!response.ok) {
            throw new Error(`Não foi possível remover a imagem promocional anterior do Cloudinary (${response.status}).`);
        }
        return;
    }

    if (configuration.provider !== 'supabase') {
        return;
    }
    const { url, serviceRoleKey } = configuration;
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

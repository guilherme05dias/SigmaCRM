import { prisma } from '../lib/prisma';
import { sendMediaWithOutbox } from './whatsappOutbox.service';

export type WeeklyPromotion = {
    enabled: boolean;
    description: string | null;
    imageUrl: string | null;
    storagePath: string | null;
    fileName: string | null;
    mimeType: string | null;
};

export function isWeeklyPromotionReady(promotion: WeeklyPromotion | null | undefined) {
    return Boolean(
        promotion?.enabled
        && promotion.description?.trim()
        && promotion.imageUrl
        && promotion.storagePath
        && promotion.fileName
        && promotion.mimeType,
    );
}
export async function getWeeklyPromotion(companyId: string): Promise<WeeklyPromotion | null> {
    const settings = await prisma.settings.findUnique({
        where: { companyId },
        select: {
            weeklyPromotionEnabled: true,
            weeklyPromotionDescription: true,
            weeklyPromotionImageUrl: true,
            weeklyPromotionStoragePath: true,
            weeklyPromotionFileName: true,
            weeklyPromotionMimeType: true,
        },
    });
    if (!settings) return null;
    return {
        enabled: settings.weeklyPromotionEnabled,
        description: settings.weeklyPromotionDescription,
        imageUrl: settings.weeklyPromotionImageUrl,
        storagePath: settings.weeklyPromotionStoragePath,
        fileName: settings.weeklyPromotionFileName,
        mimeType: settings.weeklyPromotionMimeType,
    };
}

export async function sendWeeklyPromotion(params: {
    companyId: string;
    conversationId: string;
    toPhone: string;
}) {
    const promotion = await getWeeklyPromotion(params.companyId);
    if (!promotion || !isWeeklyPromotionReady(promotion)) return { sent: false as const };
    const result = await sendMediaWithOutbox({
        companyId: params.companyId,
        conversationId: params.conversationId,
        toPhone: params.toPhone,
        type: 'IMAGE',
        mediaUrl: promotion.imageUrl!,
        fileName: promotion.fileName!,
        caption: promotion.description!.trim(),
    });
    return { sent: true as const, ...result };
}

import { Router } from 'express';
import { prisma } from '../lib/prisma';
import { authMiddleware } from '../middlewares/auth.middleware';
import { requireAdminOrSupervisor } from '../middlewares/authorization.middleware';
import { getCompanyId } from '../lib/tenant';
import { DEFAULT_CLOSING_WITH_RATING_MESSAGE, DEFAULT_INACTIVITY_CLOSING_MESSAGE } from '../services/conversationClosure.service';
import {
    deleteWeeklyPromotionImage,
    extensionForWeeklyPromotionMimeType,
    PromotionUploadValidationError,
    uploadWeeklyPromotionImage,
    weeklyPromotionImageConstraints,
} from '../services/promotionStorage.service';

const router = Router();
router.use(authMiddleware);

const defaultBusinessHours = [
    { day: 'Segunda-feira', startTime: '08:00', endTime: '18:00', status: 'OPEN' },
    { day: 'Terca-feira', startTime: '08:00', endTime: '18:00', status: 'OPEN' },
    { day: 'Quarta-feira', startTime: '08:00', endTime: '18:00', status: 'OPEN' },
    { day: 'Quinta-feira', startTime: '08:00', endTime: '18:00', status: 'OPEN' },
    { day: 'Sexta-feira', startTime: '08:00', endTime: '18:00', status: 'OPEN' },
    { day: 'Sabado', startTime: '09:00', endTime: '13:00', status: 'SPECIAL' },
    { day: 'Domingo', startTime: '', endTime: '', status: 'CLOSED' },
];

const defaultMessages = {
    welcomeMessage: 'Ola! Seja bem-vindo a Sigma Atendimento. Em instantes um de nossos consultores ira falar com voce.',
    awayMessage: 'No momento estamos fora do nosso horario de atendimento. Deixe sua mensagem e retornaremos assim que possivel. Nosso horario e das 08:00 as 18:00.',
    closingMessage: DEFAULT_CLOSING_WITH_RATING_MESSAGE,
    inactivityClosingMessage: DEFAULT_INACTIVITY_CLOSING_MESSAGE,
};

router.get('/', async (req, res) => {
    try {
        const companyId = getCompanyId(req);
        const settings = await prisma.settings.upsert({
            where: { companyId },
            update: {},
            create: {
                companyId,
                businessHours: defaultBusinessHours,
                ...defaultMessages,
            },
        });
        const company = await prisma.company.findUnique({
            where: { id: companyId },
            select: {
                defaultTechnicianId: true,
                defaultTechnician: { select: { id: true, name: true, email: true, role: true } },
                defaultDepartmentId: true,
                defaultDepartment: { select: { id: true, name: true } },
            },
        });

        res.json({
            ...settings,
            defaultTechnicianId: company?.defaultTechnicianId ?? null,
            defaultTechnician: company?.defaultTechnician ?? null,
            defaultDepartmentId: company?.defaultDepartmentId ?? null,
            defaultDepartment: company?.defaultDepartment ?? null,
        });
    } catch (error) {
        res.status(500).json({ error: 'Erro ao buscar configuracoes' });
    }
});

router.put('/', requireAdminOrSupervisor, async (req, res) => {
    try {
        const companyId = getCompanyId(req);
        const { businessHours, welcomeMessage, awayMessage, closingMessage, inactivityClosingMessage, defaultTechnicianId, defaultDepartmentId, externalServiceGroupId, externalServiceGroupName, weeklyPromotionEnabled, weeklyPromotionDescription } = req.body ?? {};
        let normalizedWeeklyPromotionDescription: string | undefined;
        if (weeklyPromotionDescription !== undefined) {
            if (typeof weeklyPromotionDescription !== 'string') {
                return res.status(400).json({ error: 'Informe uma descrição válida para a promoção.' });
            }
            const trimmedDescription = weeklyPromotionDescription.trim();
            if (trimmedDescription.length > 1000) {
                return res.status(400).json({ error: 'A descrição da promoção deve ter no máximo 1000 caracteres.' });
            }
            // A tela envia o objeto completo ao salvar outras configurações. Uma
            // descrição vazia com a promoção desativada significa "sem alteração",
            // preservando o cadastro existente para futura reativação.
            normalizedWeeklyPromotionDescription = trimmedDescription || undefined;
        }

        if (weeklyPromotionEnabled === true || normalizedWeeklyPromotionDescription !== undefined) {
            const currentPromotion = await prisma.settings.findUnique({
                where: { companyId },
                select: {
                    weeklyPromotionDescription: true,
                    weeklyPromotionImageUrl: true,
                    weeklyPromotionStoragePath: true,
                    weeklyPromotionFileName: true,
                    weeklyPromotionMimeType: true,
                },
            });
            const isComplete = Boolean(
                (normalizedWeeklyPromotionDescription ?? currentPromotion?.weeklyPromotionDescription?.trim())
                && currentPromotion?.weeklyPromotionImageUrl
                && currentPromotion?.weeklyPromotionStoragePath
                && currentPromotion?.weeklyPromotionFileName
                && currentPromotion?.weeklyPromotionMimeType,
            );
            if (weeklyPromotionEnabled === true && !isComplete) {
                return res.status(400).json({ error: 'Envie a imagem e a descrição antes de ativar a promoção.' });
            }
        }

        if (defaultTechnicianId !== undefined && defaultTechnicianId !== null && defaultTechnicianId !== '') {
            const technician = await prisma.user.findFirst({
                where: { id: defaultTechnicianId, companyId, active: true, role: { in: ['TECHNICIAN', 'ADMIN'] } },
                select: { id: true },
            });
            if (!technician) {
                return res.status(400).json({ error: 'Tecnico padrao invalido ou inativo' });
            }
        }

        if (defaultDepartmentId !== undefined && defaultDepartmentId !== null && defaultDepartmentId !== '') {
            const department = await prisma.department.findFirst({
                where: { id: defaultDepartmentId, companyId, active: true },
                select: { id: true },
            });
            if (!department) {
                return res.status(400).json({ error: 'Setor padrao invalido ou inativo' });
            }
        }

        const settings = await prisma.settings.upsert({
            where: { companyId },
            create: {
                companyId,
                businessHours: businessHours ?? defaultBusinessHours,
                welcomeMessage: welcomeMessage ?? defaultMessages.welcomeMessage,
                awayMessage: awayMessage ?? defaultMessages.awayMessage,
                closingMessage: closingMessage ?? defaultMessages.closingMessage,
                inactivityClosingMessage: inactivityClosingMessage ?? defaultMessages.inactivityClosingMessage,
                externalServiceGroupId: externalServiceGroupId || null,
                externalServiceGroupName: externalServiceGroupName || null,
                weeklyPromotionEnabled: weeklyPromotionEnabled ?? false,
                ...(normalizedWeeklyPromotionDescription !== undefined ? { weeklyPromotionDescription: normalizedWeeklyPromotionDescription } : {}),
            },
            update: {
                ...(businessHours !== undefined ? { businessHours } : {}),
                ...(welcomeMessage !== undefined ? { welcomeMessage } : {}),
                ...(awayMessage !== undefined ? { awayMessage } : {}),
                ...(closingMessage !== undefined ? { closingMessage } : {}),
                ...(inactivityClosingMessage !== undefined ? { inactivityClosingMessage } : {}),
                ...(externalServiceGroupId !== undefined ? { externalServiceGroupId: externalServiceGroupId || null } : {}),
                ...(externalServiceGroupName !== undefined ? { externalServiceGroupName: externalServiceGroupName || null } : {}),
                ...(weeklyPromotionEnabled !== undefined ? { weeklyPromotionEnabled: Boolean(weeklyPromotionEnabled) } : {}),
                ...(normalizedWeeklyPromotionDescription !== undefined ? { weeklyPromotionDescription: normalizedWeeklyPromotionDescription } : {}),
            },
        });
        const shouldUpdateCompany = defaultTechnicianId !== undefined || defaultDepartmentId !== undefined;
        const company = shouldUpdateCompany
            ? await prisma.company.update({
                where: { id: companyId },
                data: {
                    ...(defaultTechnicianId !== undefined ? { defaultTechnicianId: defaultTechnicianId || null } : {}),
                    ...(defaultDepartmentId !== undefined ? { defaultDepartmentId: defaultDepartmentId || null } : {}),
                },
                select: {
                    defaultTechnicianId: true,
                    defaultTechnician: { select: { id: true, name: true, email: true, role: true } },
                    defaultDepartmentId: true,
                    defaultDepartment: { select: { id: true, name: true } },
                },
            })
            : await prisma.company.findUnique({
                where: { id: companyId },
                select: {
                    defaultTechnicianId: true,
                    defaultTechnician: { select: { id: true, name: true, email: true, role: true } },
                    defaultDepartmentId: true,
                    defaultDepartment: { select: { id: true, name: true } },
                },
            });

        res.json({
            ...settings,
            defaultTechnicianId: company?.defaultTechnicianId ?? null,
            defaultTechnician: company?.defaultTechnician ?? null,
            defaultDepartmentId: company?.defaultDepartmentId ?? null,
            defaultDepartment: company?.defaultDepartment ?? null,
        });
    } catch (error) {
        res.status(400).json({ error: 'Erro ao salvar configuracoes' });
    }
});

router.post('/weekly-promotion', requireAdminOrSupervisor, async (req, res) => {
    let uploadedStoragePath: string | undefined;
    try {
        if (!req.is('multipart/form-data')) {
            return res.status(400).json({ error: 'Envie a promoção no formato multipart/form-data.' });
        }
        const contentLength = Number(req.headers['content-length'] || 0);
        const maxMultipartBytes = weeklyPromotionImageConstraints.maxBytes + (128 * 1024);
        if (Number.isFinite(contentLength) && contentLength > maxMultipartBytes) {
            return res.status(413).json({ error: 'A imagem da promoção deve ter no máximo 5 MB.' });
        }
        const request = new Request('http://localhost/api/settings/weekly-promotion', {
            method: req.method,
            headers: req.headers as HeadersInit,
            body: req as any,
            duplex: 'half',
        } as RequestInit & { duplex: string });
        const formData = await request.formData();
        const image = formData.get('image');
        const rawDescription = formData.get('description');
        const description = typeof rawDescription === 'string' ? rawDescription.trim() : '';
        if (!description) {
            throw new PromotionUploadValidationError('Informe a descrição da promoção.');
        }
        if (description.length > 1000) {
            throw new PromotionUploadValidationError('A descrição da promoção deve ter no máximo 1000 caracteres.');
        }
        if (!image || typeof image === 'string' || typeof (image as any).arrayBuffer !== 'function') {
            throw new PromotionUploadValidationError('Selecione uma imagem para a promoção.');
        }
        const file = image as any;
        const mimeType = String(file.type || '').toLowerCase();
        const bytes = Buffer.from(await file.arrayBuffer());
        const companyId = getCompanyId(req);
        const previous = await prisma.settings.findUnique({
            where: { companyId },
            select: { weeklyPromotionStoragePath: true },
        });
        const stored = await uploadWeeklyPromotionImage({ companyId, image: { mimeType, bytes } });
        uploadedStoragePath = stored.storagePath;
        const settings = await prisma.settings.upsert({
            where: { companyId },
            create: {
                companyId,
                businessHours: defaultBusinessHours,
                ...defaultMessages,
                weeklyPromotionEnabled: true,
                weeklyPromotionDescription: description,
                weeklyPromotionImageUrl: stored.publicUrl,
                weeklyPromotionStoragePath: stored.storagePath,
                weeklyPromotionFileName: `promocao-da-semana.${extensionForWeeklyPromotionMimeType(mimeType)}`,
                weeklyPromotionMimeType: mimeType,
            },
            update: {
                weeklyPromotionEnabled: true,
                weeklyPromotionDescription: description,
                weeklyPromotionImageUrl: stored.publicUrl,
                weeklyPromotionStoragePath: stored.storagePath,
                weeklyPromotionFileName: `promocao-da-semana.${extensionForWeeklyPromotionMimeType(mimeType)}`,
                weeklyPromotionMimeType: mimeType,
            },
        });
        uploadedStoragePath = undefined;
        if (previous?.weeklyPromotionStoragePath && previous.weeklyPromotionStoragePath !== stored.storagePath) {
            void deleteWeeklyPromotionImage(previous.weeklyPromotionStoragePath).catch((error) => {
                console.error('Não foi possível remover a imagem promocional anterior:', error);
            });
        }
        return res.status(201).json(settings);
    } catch (error) {
        if (uploadedStoragePath) {
            void deleteWeeklyPromotionImage(uploadedStoragePath).catch(() => undefined);
        }
        if (error instanceof PromotionUploadValidationError) {
            return res.status(error.statusCode).json({ error: error.message });
        }
        console.error('Erro ao salvar promoção semanal:', error);
        return res.status(500).json({ error: 'Não foi possível salvar a promoção.' });
    }
});

export default router;

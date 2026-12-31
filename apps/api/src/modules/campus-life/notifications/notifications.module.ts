import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Injectable,
  MessageEvent,
  Module,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
  Sse,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiProperty,
  ApiPropertyOptional,
  ApiTags,
} from '@nestjs/swagger';
import { ErrorCodes, PERMISSIONS } from '@scaams/constants';
import type { AuthenticatedActor } from '@scaams/shared-types';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import { Observable, from, interval, map, startWith, switchMap } from 'rxjs';
import type { Prisma } from '../../../../../../prisma/generated/client';
import {
  CurrentUser,
  InstitutionOptional,
  RequirePermissions,
  SkipEnvelope,
} from '../../../common/decorators';
import { CursorQueryDto } from '../../../common/dto/pagination-query.dto';
import { DomainException } from '../../../common/exceptions/domain.exception';
import { generateUuidV7 } from '../../../common/utils/uuid.util';
import { PrismaService } from '../../../infrastructure/database/prisma.module';
import { MailService } from '../../../infrastructure/mail/mail.module';

export class ListNotificationsQueryDto extends CursorQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @Transform(({ value }) =>
    value === 'true' ? true : value === 'false' ? false : value,
  )
  @IsBoolean()
  unreadOnly?: boolean;
}

export class NotificationPreferenceEntryDto {
  @ApiProperty({ example: 'ANNOUNCEMENT_PUBLISHED' })
  @IsString()
  @MaxLength(60)
  eventCategory!: string;

  @ApiProperty({ default: true })
  @IsBoolean()
  inAppEnabled!: boolean;

  @ApiProperty({ default: true })
  @IsBoolean()
  emailEnabled!: boolean;

  @ApiProperty({ default: true })
  @IsBoolean()
  pushEnabled!: boolean;

  @ApiProperty({ default: false })
  @IsBoolean()
  smsEnabled!: boolean;

  @ApiPropertyOptional({ example: '22:00' })
  @IsOptional()
  @IsString()
  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/, {
    message: 'quietHoursStart must match HH:mm (24-hour)',
  })
  quietHoursStart?: string | null;

  @ApiPropertyOptional({ example: '07:00' })
  @IsOptional()
  @IsString()
  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/, {
    message: 'quietHoursEnd must match HH:mm (24-hour)',
  })
  quietHoursEnd?: string | null;
}

export class UpsertNotificationPreferencesDto {
  @ApiProperty({ type: () => [NotificationPreferenceEntryDto] })
  @IsArray()
  @ArrayMaxSize(30)
  @ValidateNested({ each: true })
  @Type(() => NotificationPreferenceEntryDto)
  preferences!: NotificationPreferenceEntryDto[];
}

@Injectable()
export class NotificationsService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(MailService) private readonly mail: MailService,
  ) {}

  private scopeWhere(actor: AuthenticatedActor): Prisma.NotificationWhereInput {
    return {
      recipientUserId: actor.userId,
      institutionId: actor.activeInstitutionId ?? null,
    };
  }

  async list(actor: AuthenticatedActor, query: ListNotificationsQueryDto) {
    const take = query.limit;
    let cursorDate: Date | undefined;
    if (query.cursor) {
      const decoded = Buffer.from(query.cursor, 'base64url').toString('utf8');
      const parsed = new Date(decoded);
      if (!Number.isNaN(parsed.getTime())) {
        cursorDate = parsed;
      }
    }

    const where: Prisma.NotificationWhereInput = {
      ...this.scopeWhere(actor),
      ...(query.unreadOnly ? { readAt: null } : {}),
      ...(cursorDate ? { createdAt: { lt: cursorDate } } : {}),
    };

    const rows = await this.prisma.notification.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: take + 1,
    });

    const hasMore = rows.length > take;
    const items = hasMore ? rows.slice(0, take) : rows;
    const last = items[items.length - 1];
    const nextCursor =
      hasMore && last
        ? Buffer.from(last.createdAt.toISOString(), 'utf8').toString('base64url')
        : null;

    return { items, nextCursor, hasMore };
  }

  async unreadCount(actor: AuthenticatedActor) {
    const count = await this.prisma.notification.count({
      where: {
        ...this.scopeWhere(actor),
        readAt: null,
      },
    });
    return { unreadCount: count };
  }

  streamForActor(actor: AuthenticatedActor): Observable<MessageEvent> {
    return interval(3000).pipe(
      startWith(0),
      switchMap(() =>
        from(
          Promise.all([
            this.prisma.notification.count({
              where: { ...this.scopeWhere(actor), readAt: null },
            }),
            this.prisma.notification.findFirst({
              where: this.scopeWhere(actor),
              orderBy: { createdAt: 'desc' },
              select: {
                id: true,
                title: true,
                eventType: true,
                priority: true,
                createdAt: true,
                readAt: true,
              },
            }),
          ]),
        ),
      ),
      map(([unreadCount, latestNotification]) => ({
        data: {
          unreadCount,
          latestNotification,
          timestamp: new Date().toISOString(),
        },
      })),
    );
  }

  async markRead(actor: AuthenticatedActor, id: string) {
    const existing = await this.prisma.notification.findFirst({
      where: {
        id,
        ...this.scopeWhere(actor),
      },
    });
    if (!existing) {
      throw new DomainException(
        HttpStatus.NOT_FOUND,
        ErrorCodes.RESOURCE_NOT_FOUND,
        'Notification not found',
      );
    }

    const readAt = existing.readAt ?? new Date();
    await this.prisma.notification.update({
      where: { id: existing.id },
      data: { readAt },
    });
    return { id: existing.id, readAt };
  }

  async markAllRead(actor: AuthenticatedActor) {
    const now = new Date();
    const res = await this.prisma.notification.updateMany({
      where: {
        ...this.scopeWhere(actor),
        readAt: null,
      },
      data: { readAt: now },
    });
    return { updatedCount: res.count };
  }

  async getPreferences(actor: AuthenticatedActor) {
    if (!actor.activeInstitutionId) {
      return [];
    }
    return this.prisma.notificationPreference.findMany({
      where: {
        institutionId: actor.activeInstitutionId,
        userId: actor.userId,
      },
      orderBy: { eventCategory: 'asc' },
    });
  }

  async upsertPreferences(
    actor: AuthenticatedActor,
    dto: UpsertNotificationPreferencesDto,
  ) {
    if (!actor.activeInstitutionId) {
      throw new DomainException(
        HttpStatus.BAD_REQUEST,
        ErrorCodes.NO_ACTIVE_MEMBERSHIP,
        'Active institution membership required to store notification preferences',
      );
    }
    const institutionId = actor.activeInstitutionId;

    const updated = await this.prisma.$transaction(async (tx) => {
      const results = [];
      for (const p of dto.preferences) {
        const row = await tx.notificationPreference.upsert({
          where: {
            institutionId_userId_eventCategory: {
              institutionId,
              userId: actor.userId,
              eventCategory: p.eventCategory.trim().toUpperCase(),
            },
          },
          update: {
            inAppEnabled: p.inAppEnabled,
            emailEnabled: p.emailEnabled,
            pushEnabled: p.pushEnabled,
            smsEnabled: p.smsEnabled,
            quietHoursStart: p.quietHoursStart ?? null,
            quietHoursEnd: p.quietHoursEnd ?? null,
          },
          create: {
            id: generateUuidV7(),
            institutionId,
            userId: actor.userId,
            eventCategory: p.eventCategory.trim().toUpperCase(),
            inAppEnabled: p.inAppEnabled,
            emailEnabled: p.emailEnabled,
            pushEnabled: p.pushEnabled,
            smsEnabled: p.smsEnabled,
            quietHoursStart: p.quietHoursStart ?? null,
            quietHoursEnd: p.quietHoursEnd ?? null,
          },
        });
        results.push(row);
      }
      return results;
    });

    return updated;
  }

  /**
   * Used by Worker processor to honor user channel preferences and record
   * durable NotificationDelivery receipts for announcements, assignments, and results.
   */
  async deliverEventToUsers(params: {
    institutionId: string | null;
    recipientUserIds: string[];
    eventCategory: string;
    subject: string;
    body: string;
  }) {
    if (params.recipientUserIds.length === 0) {
      return { emailsSent: 0, skippedByPreference: 0 };
    }

    const users = await this.prisma.user.findMany({
      where: { id: { in: params.recipientUserIds }, deletedAt: null },
      select: { id: true, email: true },
    });

    const prefs = params.institutionId
      ? await this.prisma.notificationPreference.findMany({
          where: {
            institutionId: params.institutionId,
            userId: { in: params.recipientUserIds },
            eventCategory: params.eventCategory,
          },
        })
      : [];
    const prefMap = new Map(prefs.map((p) => [p.userId, p]));

    let emailsSent = 0;
    let skippedByPreference = 0;

    for (const u of users) {
      const pref = prefMap.get(u.id);
      const emailAllowed = pref ? pref.emailEnabled : true;
      if (!emailAllowed || !u.email) {
        skippedByPreference += 1;
        continue;
      }
      const latestNotif = await this.prisma.notification.findFirst({
        where: {
          institutionId: params.institutionId,
          recipientUserId: u.id,
        },
        orderBy: { createdAt: 'desc' },
        select: { id: true },
      });

      try {
        const sent = await this.mail.sendMail({
          to: u.email,
          subject: params.subject,
          text: params.body,
        });
        emailsSent += 1;
        if (latestNotif) {
          await this.prisma.notificationDelivery.create({
            data: {
              id: generateUuidV7(),
              institutionId: params.institutionId,
              notificationId: latestNotif.id,
              channel: 'EMAIL',
              status: 'SENT',
              providerMessageId: sent.messageId,
              attemptCount: 1,
              sentAt: new Date(),
            },
          });
        }
      } catch (err) {
        if (latestNotif) {
          await this.prisma.notificationDelivery.create({
            data: {
              id: generateUuidV7(),
              institutionId: params.institutionId,
              notificationId: latestNotif.id,
              channel: 'EMAIL',
              status: 'FAILED',
              attemptCount: 1,
              lastError: err instanceof Error ? err.message : String(err),
            },
          });
        }
      }
    }

    return { emailsSent, skippedByPreference };
  }
}

@ApiTags('Notifications')
@ApiBearerAuth()
@Controller()
export class NotificationsController {
  constructor(
    @Inject(NotificationsService)
    private readonly notificationsService: NotificationsService,
  ) {}

  @Get('notifications')
  @InstitutionOptional()
  @RequirePermissions(PERMISSIONS.NOTIFICATION_SELF_READ)
  @ApiOperation({ summary: 'Cursor-paginated notifications for authenticated user' })
  list(
    @CurrentUser() actor: AuthenticatedActor,
    @Query() query: ListNotificationsQueryDto,
  ) {
    return this.notificationsService.list(actor, query);
  }

  @Get('notifications/unread-count')
  @InstitutionOptional()
  @RequirePermissions(PERMISSIONS.NOTIFICATION_SELF_READ)
  @ApiOperation({ summary: 'Get unread notification count badge' })
  unreadCount(@CurrentUser() actor: AuthenticatedActor) {
    return this.notificationsService.unreadCount(actor);
  }

  @Sse('notifications/stream')
  @SkipEnvelope()
  @InstitutionOptional()
  @RequirePermissions(PERMISSIONS.NOTIFICATION_SELF_READ)
  @ApiOperation({ summary: 'Real-time Server-Sent Events notification stream' })
  stream(@CurrentUser() actor: AuthenticatedActor): Observable<MessageEvent> {
    return this.notificationsService.streamForActor(actor);
  }

  @Patch('notifications/:id/read')
  @InstitutionOptional()
  @RequirePermissions(PERMISSIONS.NOTIFICATION_SELF_MANAGE)
  @ApiOperation({ summary: 'Mark notification read' })
  markRead(
    @CurrentUser() actor: AuthenticatedActor,
    @Param('id', new ParseUUIDPipe()) id: string,
  ) {
    return this.notificationsService.markRead(actor, id);
  }

  @Post('notifications/read-all')
  @HttpCode(HttpStatus.OK)
  @InstitutionOptional()
  @RequirePermissions(PERMISSIONS.NOTIFICATION_SELF_MANAGE)
  @ApiOperation({ summary: 'Mark all unread notifications read' })
  markAllRead(@CurrentUser() actor: AuthenticatedActor) {
    return this.notificationsService.markAllRead(actor);
  }

  @Get('notification-preferences')
  @InstitutionOptional()
  @RequirePermissions(PERMISSIONS.NOTIFICATION_PREF_SELF_MANAGE)
  @ApiOperation({ summary: 'List notification delivery preferences' })
  getPreferences(@CurrentUser() actor: AuthenticatedActor) {
    return this.notificationsService.getPreferences(actor);
  }

  @Put('notification-preferences')
  @InstitutionOptional()
  @RequirePermissions(PERMISSIONS.NOTIFICATION_PREF_SELF_MANAGE)
  @ApiOperation({ summary: 'Upsert notification channel preferences' })
  upsertPreferences(
    @CurrentUser() actor: AuthenticatedActor,
    @Body() dto: UpsertNotificationPreferencesDto,
  ) {
    return this.notificationsService.upsertPreferences(actor, dto);
  }
}

@Module({
  controllers: [NotificationsController],
  providers: [NotificationsService],
  exports: [NotificationsService],
})
export class NotificationsModule {}

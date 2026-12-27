import { Global, Inject, Injectable, Logger, Module } from '@nestjs/common';
import nodemailer, { type Transporter } from 'nodemailer';
import { AppConfigService } from '../../common/config/app-config.module';

@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);
  private readonly transporter: Transporter;

  constructor(
    @Inject(AppConfigService) private readonly config: AppConfigService,
  ) {
    this.transporter = nodemailer.createTransport({
      host: config.smtp.host,
      port: config.smtp.port,
      secure: false,
      ...(config.smtp.user && config.smtp.pass
        ? {
            auth: {
              user: config.smtp.user,
              pass: config.smtp.pass,
            },
          }
        : {}),
    });
  }

  async verifyConnection(): Promise<boolean> {
    try {
      await this.transporter.verify();
      return true;
    } catch (err) {
      this.logger.warn(
        `SMTP verify failed: ${err instanceof Error ? err.message : String(err)}`,
      );
      return false;
    }
  }

  async sendMail(params: {
    to: string;
    subject: string;
    text: string;
    html?: string;
  }): Promise<{ messageId: string }> {
    const info = await this.transporter.sendMail({
      from: this.config.smtp.from,
      to: params.to,
      subject: params.subject,
      text: params.text,
      html: params.html,
    });
    return { messageId: info.messageId };
  }
}

@Global()
@Module({
  providers: [MailService],
  exports: [MailService],
})
export class MailModule {}

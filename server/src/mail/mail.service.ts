import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createTransport, Transporter } from 'nodemailer';

@Injectable()
export class MailService {
  private readonly transport: Transporter;

  constructor(config: ConfigService) {
    this.transport = createTransport({
      host: config.get('SMTP_HOST'),
      port: Number(config.get('SMTP_PORT')),
    });
  }

  async sendConfirmation(to: string, link: string) {
    await this.transport.sendMail({
      from: 'AREA <no-reply@area.local>',
      to,
      subject: 'Confirm your AREA account',
      text: `Click this link to confirm your account: ${link}`,
    });
  }
}

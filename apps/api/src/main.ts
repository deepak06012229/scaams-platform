import 'reflect-metadata';
import { Logger } from '@nestjs/common';
import { AppConfigService } from './common/config/app-config.module';
import { createConfiguredApp } from './create-app';

async function bootstrap(): Promise<void> {
  const app = await createConfiguredApp();
  const config = app.get(AppConfigService);
  await app.listen(config.port);

  const logger = new Logger('BootstrapAPI');
  logger.log(
    `SCAAMS 2.0 API running at http://localhost:${config.port}/${config.apiPrefix} (env=${config.nodeEnv})`,
  );
  if (!config.isProduction) {
    logger.log(`Swagger docs at http://localhost:${config.port}/api/docs`);
  }
}

void bootstrap();
